import { useEffect, useRef } from "react";
import { apiUrl } from "@/lib/admin-api";
import {
  RealtimeMessageType,
  RealtimePath,
  type RealtimeEvent,
  type RealtimeTopic,
} from "@/constants/realtime.constants";

const RECONNECT_DELAY_MS = 3_000;
const MAX_RECONNECT_DELAY_MS = 30_000;

/** Authenticated warehouse-scoped event stream. Only committed change hints are sent. */
export function useWarehouseRealtime(
  warehouseIds: readonly (string | undefined)[],
  topics: readonly RealtimeTopic[],
  onEvent: (event: RealtimeEvent) => void,
  onConnected?: () => void,
) {
  const callback = useRef(onEvent);
  callback.current = onEvent;
  const connectedCallback = useRef(onConnected);
  connectedCallback.current = onConnected;
  const warehouseKey = [...new Set(warehouseIds.filter((id): id is string => !!id))]
    .sort()
    .join(",");
  const topicKey = [...new Set(topics)].sort().join(",");

  useEffect(() => {
    if (!warehouseKey || !topicKey || typeof window === "undefined" || !("WebSocket" in window))
      return;
    const ids = warehouseKey.split(",");
    const requested = new Set(topicKey.split(","));
    const sockets = new Set<WebSocket>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let stopped = false;
    const connect = (warehouseId: string, delay = RECONNECT_DELAY_MS) => {
      if (stopped) return;
      const base = new URL(apiUrl(""), window.location.href);
      base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
      base.pathname = RealtimePath;
      base.search = new URLSearchParams({ warehouseId }).toString();
      const socket = new WebSocket(base);
      sockets.add(socket);
      socket.onopen = () => {
        delay = RECONNECT_DELAY_MS;
        connectedCallback.current?.();
      };
      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(String(message.data)) as RealtimeEvent;
          if (
            event.type === RealtimeMessageType.Changed &&
            requested.has(event.topic) &&
            event.warehouseId === warehouseId
          )
            callback.current(event);
        } catch {
          /* Ignore malformed or unrelated messages. */
        }
      };
      socket.onclose = () => {
        sockets.delete(socket);
        if (stopped) return;
        const timer = setTimeout(() => {
          timers.delete(timer);
          connect(warehouseId, Math.min(delay * 2, MAX_RECONNECT_DELAY_MS));
        }, delay);
        timers.add(timer);
      };
      socket.onerror = () => socket.close();
    };
    ids.forEach((id) => connect(id));
    return () => {
      stopped = true;
      timers.forEach(clearTimeout);
      sockets.forEach((socket) => socket.close());
      timers.clear();
      sockets.clear();
    };
  }, [warehouseKey, topicKey]);
}
