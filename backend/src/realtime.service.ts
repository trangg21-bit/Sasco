import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { Client } from "pg";
import { WebSocket, WebSocketServer } from "ws";
import { AuthService } from "./admin/auth.service";
import { Permission } from "./admin/keys";
import { sessionToken } from "./admin/security";
import { appOrigins } from "./config";
import { DatabaseService } from "./database.service";
import { Realtime as RealtimeKey, RealtimeTopic, type RealtimeTopic as Topic } from "./realtime.keys";

interface EventPayload { topic: Topic; warehouseId: string; resourceId: string }
interface Watcher { warehouseId: string; token: string; alive: boolean }
const HEARTBEAT_MS = 25_000;
const RECONNECT_MS = 5_000;
const TOPIC_PERMISSION: Record<Topic, readonly string[]> = {
  [RealtimeTopic.Audit]: [Permission.AuditsRead],
  [RealtimeTopic.Receipt]: [Permission.ReceiptsRead, Permission.ReceiptsWrite],
  [RealtimeTopic.Inventory]: [Permission.InventoryRead, Permission.RfidRead, Permission.RfidWrite],
  [RealtimeTopic.Pos]: [Permission.PosSell],
  [RealtimeTopic.Gate]: [Permission.RfidRead],
  [RealtimeTopic.Labels]: [Permission.LabelsRead, Permission.LabelsWrite],
};

@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly server = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  private readonly watchers = new Map<WebSocket, Watcher>();
  private listener?: Client;
  private listening = false;
  private closing = false;
  private http?: Server;
  private heartbeat?: NodeJS.Timeout;
  private reconnect?: NodeJS.Timeout;

  constructor(private readonly db: DatabaseService, private readonly auth: AuthService) {}

  start(http: Server) {
    this.http = http;
    http.on("upgrade", this.upgrade);
    this.heartbeat = setInterval(() => {
      for (const [socket, watcher] of this.watchers) {
        if (!watcher.alive) socket.terminate();
        else if (socket.readyState === WebSocket.OPEN) { watcher.alive = false; socket.ping(); }
      }
    }, HEARTBEAT_MS);
    void this.listen();
  }

  private async listen() {
    if (this.closing || this.listener) return;
    const client = new Client({ connectionTimeoutMillis: 5_000 });
    this.listener = client;
    const disconnected = () => {
      if (this.listener !== client || this.closing) return;
      this.listener = undefined;
      this.listening = false;
      for (const socket of this.watchers.keys()) socket.close(1012, "Reconnect");
      this.logger.warn("Kết nối thông báo realtime bị gián đoạn. Đang thử kết nối lại.");
      void client.end().catch(() => {});
      this.reconnect = setTimeout(() => { void this.listen(); }, RECONNECT_MS);
    };
    client.on("error", disconnected);
    client.once("end", disconnected);
    client.on("notification", message => {
      if (message.channel === RealtimeKey.Channel && message.payload) {
        try { void this.notify(JSON.parse(message.payload) as EventPayload); }
        catch { this.logger.warn("Bỏ qua sự kiện realtime không hợp lệ."); }
      }
    });
    try {
      await client.connect();
      await client.query(`LISTEN ${RealtimeKey.Channel}`);
      if (this.listener === client && !this.closing) this.listening = true;
    } catch { disconnected(); }
  }

  private async canWatch(token: string, warehouseId: string, topic?: Topic) {
    const user = await this.auth.session(token);
    if (!user || !user.warehouseIds.includes(warehouseId)) return false;
    if (topic) return TOPIC_PERMISSION[topic].some(permission => user.permissions.includes(permission));
    return Object.values(TOPIC_PERMISSION).some(permissions => permissions.some(permission => user.permissions.includes(permission)));
  }

  private upgrade = (request: IncomingMessage, connection: Duplex, head: Buffer) => {
    let url: URL;
    try { url = new URL(request.url ?? "/", "http://localhost"); }
    catch { return connection.destroy(); }
    if (url.pathname !== RealtimeKey.Path) return;
    const warehouseId = url.searchParams.get("warehouseId")?.toLowerCase();
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const token = sessionToken(request);
    const bearer = request.headers.authorization?.startsWith("Bearer ");
    const origin = request.headers.origin;
    const trustedOrigin = origin && (appOrigins.some(value => value.trim() === origin) || origin === `https://${request.headers.host}` || origin === `http://${request.headers.host}`);
    if (!warehouseId || !uuid.test(warehouseId) || !token || (!bearer && !trustedOrigin)) return connection.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    void this.canWatch(token, warehouseId).then(authorized => {
      if (connection.destroyed) return;
      if (!authorized) return connection.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      if (this.closing || !this.listening) return connection.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
      this.server.handleUpgrade(request, connection, head, socket => {
        const watcher = { warehouseId, token, alive: true };
        this.watchers.set(socket, watcher);
        socket.on("pong", () => { watcher.alive = true; });
        socket.on("error", () => socket.terminate());
        socket.once("close", () => this.watchers.delete(socket));
      });
    }).catch(() => connection.destroy());
  };

  private async notify(event: EventPayload) {
    if (!event?.warehouseId || !event?.resourceId || !Object.values(RealtimeTopic).includes(event.topic)) return;
    await Promise.all([...this.watchers].map(async ([socket, watcher]) => {
      if (watcher.warehouseId !== event.warehouseId || socket.readyState !== WebSocket.OPEN) return;
      try {
        if (await this.canWatch(watcher.token, watcher.warehouseId, event.topic)) {
          if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: RealtimeKey.Changed, ...event }));
        } else if (!(await this.canWatch(watcher.token, watcher.warehouseId))) socket.close(1008, "Session expired");
      } catch { socket.close(1012, "Reconnect"); }
    }));
  }

  async onModuleDestroy() {
    this.closing = true;
    this.http?.off("upgrade", this.upgrade);
    clearTimeout(this.reconnect);
    clearInterval(this.heartbeat);
    for (const socket of this.watchers.keys()) socket.terminate();
    this.server.close();
    await this.listener?.end().catch(() => {});
  }
}
