import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { Client } from "pg";
import { WebSocket, WebSocketServer } from "ws";
import { AuthService } from "../../admin/auth.service";
import { Permission } from "../../admin/keys";
import { sessionToken } from "../../admin/security";
import { appOrigins } from "../../config";
import { DatabaseService } from "../../database.service";
import { Realtime as GeneralRealtime } from "../../realtime.keys";
import { auditId as auditIdSchema } from "./dto/inventory-audit.dto";
import { InventoryAuditRealtime as Realtime } from "./inventory-audit.keys";

interface Watcher { auditId: string; token: string; alive: boolean }
const HEARTBEAT_MS = 25_000;
const RECONNECT_MS = 5_000;

@Injectable()
export class InventoryAuditRealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(InventoryAuditRealtimeService.name);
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
        if (!watcher.alive) {
          socket.terminate();
        } else if (socket.readyState === WebSocket.OPEN) {
          watcher.alive = false;
          socket.ping();
        }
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
      this.logger.warn("Kết nối thông báo kiểm kê bị gián đoạn. Đang thử kết nối lại.");
      void client.end().catch(() => {});
      this.reconnect = setTimeout(() => { void this.listen(); }, RECONNECT_MS);
    };
    client.on("error", disconnected);
    client.once("end", disconnected);
    client.on("notification", message => {
      if (message.channel === Realtime.Channel && message.payload) void this.notify(message.payload);
    });
    try {
      await client.connect();
      await client.query(`LISTEN ${Realtime.Channel}`);
      if (this.listener === client && !this.closing) this.listening = true;
    } catch {
      disconnected();
    }
  }

  private async canWatch(token: string, auditId: string) {
    const user = await this.auth.session(token);
    if (!user?.permissions.includes(Permission.AuditsRead)) return false;
    const result = await this.db.pool.query(
      "SELECT 1 FROM sasco.inventory_audits WHERE id=$1 AND warehouse_id=ANY($2::uuid[])", [auditId, user.warehouseIds]);
    return !!result.rowCount;
  }

  private upgrade = (request: IncomingMessage, connection: Duplex, head: Buffer) => {
    let url: URL;
    try { url = new URL(request.url ?? "/", "http://localhost"); }
    catch { return connection.destroy(); }
    if (url.pathname === GeneralRealtime.Path) return;
    if (url.pathname !== Realtime.Path) return connection.destroy();
    const parsed = auditIdSchema.safeParse(url.searchParams.get("auditId"));
    const token = sessionToken(request);
    const bearer = request.headers.authorization?.startsWith("Bearer ");
    const origin = request.headers.origin;
    const trustedOrigin = origin && (appOrigins.some(value => value.trim() === origin) ||
      origin === `https://${request.headers.host}` || origin === `http://${request.headers.host}`);
    if (!parsed.success || !token || (!bearer && !trustedOrigin)) return connection.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    const auditId = parsed.data.toLowerCase();
    void this.canWatch(token, auditId).then(authorized => {
      if (connection.destroyed) return;
      if (!authorized) return connection.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      if (this.closing || !this.listening) return connection.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
      this.server.handleUpgrade(request, connection, head, (socket: WebSocket) => {
        const watcher = { auditId, token, alive: true };
        this.watchers.set(socket, watcher);
        socket.on("pong", () => { watcher.alive = true; });
        socket.on("error", () => socket.terminate());
        socket.once("close", () => this.watchers.delete(socket));
      });
    }).catch(() => connection.destroy());
  };

  private async notify(auditId: string) {
    await Promise.all([...this.watchers].map(async ([socket, watcher]) => {
      if (watcher.auditId !== auditId || socket.readyState !== WebSocket.OPEN) return;
      try {
        if (await this.canWatch(watcher.token, auditId)) {
          if (socket.readyState === WebSocket.OPEN) socket.send(Realtime.Changed);
        } else socket.close(1008, "Session expired");
      } catch {
        socket.close(1012, "Reconnect");
      }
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
