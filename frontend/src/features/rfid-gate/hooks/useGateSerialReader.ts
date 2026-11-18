import { useCallback, useEffect, useRef, useState } from "react";
import {
  CARINA_SERIAL_OPTIONS,
  CarinaReport,
  CarinaReportStream,
  parseCarinaReport,
  type CarinaSerial,
  type CarinaSerialPort,
} from "@/lib/carina-reader";
import { readGatePreference, saveGatePreference, forgetGatePreference } from "../gate-preferences";

export function useGateSerialReader({
  onFrame,
  preferenceKey = "",
  enabled = true,
}: {
  onFrame: (report: CarinaReport) => void;
  preferenceKey?: string;
  enabled?: boolean;
}) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRaw, setLastRaw] = useState<string>("");
  const [lastReceivedAt, setLastReceivedAt] = useState<Date | null>(null);
  const [frameCount, setFrameCount] = useState(0);

  const mountedRef = useRef(true);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  const sessionRef = useRef<{
    stop: boolean;
    reader: ReadableStreamDefaultReader<Uint8Array> | null;
    port: CarinaSerialPort | null;
  } | null>(null);

  const isSupported =
    typeof navigator !== "undefined" &&
    "serial" in navigator &&
    (typeof window !== "undefined" ? window.isSecureContext : false);

  const stopSession = useCallback(async () => {
    if (sessionRef.current) {
      sessionRef.current.stop = true;
      try {
        await sessionRef.current.reader?.cancel();
      } catch {}
    }
    if (mountedRef.current) {
      setConnected(false);
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    forgetGatePreference(preferenceKey);
    await stopSession();
  }, [preferenceKey, stopSession]);

  const connect = useCallback(async (restore = false) => {
    if (sessionRef.current) return;
    if (!enabled) return;
    if (!isSupported) {
      setError("Trình duyệt không hỗ trợ Web Serial hoặc trang chưa mở qua HTTPS/localhost.");
      return;
    }

    const serial = (navigator as Navigator & { serial?: CarinaSerial }).serial;
    if (!serial) {
      setError("Không tìm thấy giao diện Web Serial.");
      return;
    }

    setConnecting(true);
    setError(null);

    const current = {
      stop: false,
      reader: null as ReadableStreamDefaultReader<Uint8Array> | null,
      port: null as CarinaSerialPort | null,
    };
    sessionRef.current = current;

    let port: CarinaSerialPort | null = null;
    let opened = false;

    try {
      if (restore) {
        const saved = readGatePreference(preferenceKey);
        if (!saved || typeof saved !== "object") return;
        const info = saved as { usbVendorId?: number; usbProductId?: number };
        const ports = await serial.getPorts();
        const matches = ports.filter((candidate) => {
          const actual = candidate.getInfo();
          return actual.usbVendorId === info.usbVendorId && actual.usbProductId === info.usbProductId;
        });
        if (matches.length !== 1) {
          setError(matches.length ? "Có nhiều thiết bị cùng loại. Bấm Kết nối để chọn đúng máy đọc." : "Thiết bị đã lưu chưa cắm hoặc quyền truy cập đã thay đổi. Bấm Kết nối để chọn lại.");
          return;
        }
        port = matches[0]!;
      } else {
        port = await serial.requestPort();
      }
      current.port = port;
      if (current.stop) return;

      await port.open(CARINA_SERIAL_OPTIONS);
      opened = true;
      if (current.stop) return;
      saveGatePreference(preferenceKey, port.getInfo?.() ?? {});

      if (!port.readable) {
        throw new Error("Cổng serial không cung cấp luồng đọc dữ liệu.");
      }

      const reader = port.readable.getReader();
      current.reader = reader;

      if (mountedRef.current) {
        setConnected(true);
        setConnecting(false);
        setError(null);
      }

      const stream = new CarinaReportStream();
      const decoder = new TextDecoder();

      while (!current.stop) {
        const { value, done } = await reader.read();
        if (done || current.stop) break;

        const text = decoder.decode(value, { stream: true });
        const lines = stream.push(text);

        for (const line of lines) {
          if (!mountedRef.current || current.stop) break;
          setLastRaw(line);
          setLastReceivedAt(new Date());

          const report = parseCarinaReport(line);
          if (report) {
            setFrameCount((c) => c + 1);
            onFrameRef.current(report);
          }
        }
      }
    } catch (err: unknown) {
      if (
        mountedRef.current &&
        !current.stop &&
        !(err instanceof DOMException && err.name === "NotFoundError")
      ) {
        const msg =
          err instanceof Error
            ? err.message
            : "Lỗi kết nối thiết bị qua cổng serial.";
        setError(
          `${msg}. Đảm bảo COM11 không bị chiếm dụng bởi ứng dụng khác (Hercules, Terminal...).`,
        );
      }
    } finally {
      current.reader?.releaseLock();
      try {
        if (opened) await port?.close();
      } catch {}
      if (sessionRef.current === current) {
        sessionRef.current = null;
      }
      if (mountedRef.current) {
        setConnected(false);
        setConnecting(false);
      }
    }
  }, [isSupported, enabled, preferenceKey]);

  const restoredKey = useRef("");
  useEffect(() => {
    if (!enabled || !isSupported || !preferenceKey || restoredKey.current === preferenceKey) return;
    restoredKey.current = preferenceKey;
    if (readGatePreference(preferenceKey)) void connect(true);
  }, [enabled, isSupported, preferenceKey, connect]);

  useEffect(() => { if (!enabled) void stopSession(); }, [enabled, stopSession]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopSession();
    };
  }, [stopSession]);

  return {
    isSupported,
    connected,
    connecting,
    error,
    lastRaw,
    lastReceivedAt,
    frameCount,
    connect,
    disconnect,
  };
}
