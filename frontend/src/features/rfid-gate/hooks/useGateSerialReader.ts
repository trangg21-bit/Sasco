import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CARINA_BAUD_RATES,
  CARINA_SERIAL_OPTIONS,
  CarinaReport,
  CarinaReportStream,
  parseCarinaReport,
  type CarinaBaudRate,
  type CarinaSerial,
  type CarinaSerialPort,
} from "@/lib/carina-reader";
import { openSerialPortSafely, SerialPortBusyError } from "@/lib/serial-port";
import { readGatePreference, saveGatePreference, forgetGatePreference } from "../gate-preferences";
const SERIAL_UI_INTERVAL_MS = 200;
const SERIAL_HEX_PREVIEW_BYTES = 64;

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
  const [baudRate, setBaudRate] = useState<CarinaBaudRate>(CARINA_SERIAL_OPTIONS.baudRate);
  const [error, setError] = useState<string | null>(null);
  const [lastRaw, setLastRaw] = useState<string>("");
  const [rawHexPreview, setRawHexPreview] = useState("");
  const [lastReceivedAt, setLastReceivedAt] = useState<Date | null>(null);
  const [frameCount, setFrameCount] = useState(0);

  const mountedRef = useRef(true);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  const sessionRef = useRef<{
    stop: boolean;
    reader: ReadableStreamDefaultReader<Uint8Array> | null;
    done: Promise<void>;
  } | null>(null);

  const isSupported =
    typeof navigator !== "undefined" &&
    "serial" in navigator &&
    (typeof window !== "undefined" ? window.isSecureContext : false);

  const stopSession = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    session.stop = true;
    try {
      await session.reader?.cancel();
    } catch {}
    await session.done;
    if (sessionRef.current === session) {
      sessionRef.current = null;
    }
  }, []);

  const disconnect = useCallback(async () => {
    forgetGatePreference(preferenceKey);
    await stopSession();
  }, [preferenceKey, stopSession]);

  const connect = useCallback(async (restore = false) => {
    if (sessionRef.current && !sessionRef.current.stop) return;
    if (sessionRef.current) {
      await stopSession();
      if (sessionRef.current) return;
    }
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

    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    const current = {
      stop: false,
      reader: null as ReadableStreamDefaultReader<Uint8Array> | null,
      done,
    };
    sessionRef.current = current;

    let port: CarinaSerialPort | null = null;
    let connectionBaud = baudRate;
    let closePort: (() => Promise<void>) | undefined;
    let uiTimer: ReturnType<typeof setTimeout> | undefined;
    let pendingFrames = 0;
    let latestLine = "";
    let recentBytes: number[] = [];
    let receivedAt: Date | null = null;
    const flushUi = () => {
      uiTimer = undefined;
      if (!mountedRef.current || sessionRef.current !== current) return;
      setLastRaw(latestLine);
      setRawHexPreview(recentBytes.map(byte => byte.toString(16).padStart(2, "0").toUpperCase()).join(" "));
      setLastReceivedAt(receivedAt);
      const count = pendingFrames;
      pendingFrames = 0;
      if (count) setFrameCount(value => value + count);
    };

    try {
      if (restore) {
        const saved = readGatePreference(preferenceKey);
        if (!saved || typeof saved !== "object") return;
        const info = saved as { usbVendorId?: number; usbProductId?: number; baudRate?: number };
        connectionBaud = CARINA_BAUD_RATES.find(rate => rate === info.baudRate) ?? CARINA_SERIAL_OPTIONS.baudRate;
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
      if (current.stop) return;

      closePort = await openSerialPortSafely(port, { ...CARINA_SERIAL_OPTIONS, baudRate: connectionBaud });
      if (current.stop) return;
      setBaudRate(connectionBaud);
      setLastRaw("");
      setRawHexPreview("");
      setLastReceivedAt(null);
      setFrameCount(0);

      if (!port.readable) {
        throw new Error("Cổng serial không cung cấp luồng đọc dữ liệu.");
      }

      // Đầu đọc có thể đã bị dừng quét từ tool cấu hình.
      if (!port.writable) {
        throw new Error("Cổng serial không cung cấp luồng gửi lệnh quét Gen2");
      }
      const writer = port.writable.getWriter();
      try {
        await writer.write(new TextEncoder().encode(">f\r\n"));
      } catch {
        throw new Error("Không gửi được lệnh bắt đầu quét Gen2");
      } finally {
        writer.releaseLock();
      }
      if (current.stop) return;
      saveGatePreference(preferenceKey, { ...port.getInfo?.(), baudRate: connectionBaud });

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
        if (!value?.length) continue;

        receivedAt = new Date();
        recentBytes = [...recentBytes, ...value.subarray(-SERIAL_HEX_PREVIEW_BYTES)].slice(-SERIAL_HEX_PREVIEW_BYTES);
        const text = decoder.decode(value, { stream: true });
        const lines = stream.push(text);

        for (const line of lines) {
          if (!mountedRef.current || current.stop) break;
          latestLine = line;

          const report = parseCarinaReport(line);
          if (report) {
            pendingFrames++;
            onFrameRef.current(report);
          }
        }
        if (uiTimer === undefined) uiTimer = setTimeout(flushUi, SERIAL_UI_INTERVAL_MS);
      }
    } catch (err: unknown) {
      if (mountedRef.current && !current.stop) {
        if (err instanceof DOMException && err.name === "NotFoundError") {
          const msg = "Chưa chọn cổng hoặc không tìm thấy thiết bị cổng an ninh RFID. Vui lòng cắm cáp kết nối và thử lại.";
          setError(msg);
          toast.error(msg);
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : "Lỗi kết nối thiết bị qua cổng serial.";
          const fullMsg = err instanceof SerialPortBusyError
            ? msg
            : `${msg.replace(/\.$/, "")}. Kiểm tra cáp và đóng ứng dụng khác đang dùng cổng COM.`;
          setError(fullMsg);
          toast.error(fullMsg);
        }
      }
    } finally {
      if (uiTimer !== undefined) clearTimeout(uiTimer);
      flushUi();
      current.reader?.releaseLock();
      try {
        await closePort?.();
      } catch {}
      if (sessionRef.current === current) {
        sessionRef.current = null;
      }
      if (mountedRef.current) {
        setConnected(false);
        setConnecting(false);
      }
      resolveDone();
    }
  }, [isSupported, enabled, preferenceKey, baudRate, stopSession]);

  const restoredKey = useRef("");
  useEffect(() => {
    if (!enabled) {
      restoredKey.current = "";
      void stopSession();
      return;
    }
    if (!isSupported || !preferenceKey || restoredKey.current === preferenceKey) return;
    restoredKey.current = preferenceKey;
    if (readGatePreference(preferenceKey)) void connect(true);
  }, [enabled, isSupported, preferenceKey, connect, stopSession]);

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
    baudRate,
    setBaudRate,
    error,
    lastRaw,
    rawHexPreview,
    lastReceivedAt,
    frameCount,
    connect,
    disconnect,
  };
}
