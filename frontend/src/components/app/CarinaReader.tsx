import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CARINA_SERIAL_OPTIONS,
  CarinaReportStream,
  parseCarinaReport,
  type CarinaSerial,
  type CarinaSerialPort,
} from "@/lib/carina-reader";
import { openSerialPortSafely, SerialPortBusyError } from "@/lib/serial-port";
import {
  GateStorageKey,
  readGatePreference,
  saveGatePreference,
} from "@/features/rfid-gate/gate-preferences";

export function CarinaReader({ onEpc }: { onEpc: (epc: string) => void }) {
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastRaw, setLastRaw] = useState("");
  const [count, setCount] = useState(0);
  const mounted = useRef(true);
  const callback = useRef(onEpc);
  callback.current = onEpc;
  const session = useRef<{
    stop: boolean;
    reader: ReadableStreamDefaultReader<Uint8Array> | null;
    done: Promise<void>;
  } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (session.current) {
        session.current.stop = true;
        void session.current.reader?.cancel().catch(() => {});
      }
    };
  }, []);

  async function connect() {
    if (session.current && !session.current.stop) return;
    const previous = session.current;
    if (previous) {
      try {
        await previous.reader?.cancel();
      } catch {}
      await previous.done;
      if (session.current || !mounted.current) return;
    }
    const serial = (navigator as Navigator & { serial?: CarinaSerial }).serial;
    if (!serial || !window.isSecureContext) {
      setError("Mở SASCO bằng Chrome/Edge qua HTTPS hoặc localhost để kết nối máy đọc.");
      return;
    }
    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    const current = { stop: false, reader: null as ReadableStreamDefaultReader<Uint8Array> | null, done };
    session.current = current;
    setBusy(true);
    setError("");
    let port: CarinaSerialPort | null = null;
    let closePort: (() => Promise<void>) | undefined;
    try {
      const saved = readGatePreference(GateStorageKey.Device);
      const info = saved && typeof saved === "object" ? (saved as { usbVendorId?: number; usbProductId?: number }) : null;
      if (info) {
        const ports = await serial.getPorts();
        const matches = ports.filter((candidate) => {
          const actual = candidate.getInfo?.() ?? {};
          return actual.usbVendorId === info.usbVendorId && actual.usbProductId === info.usbProductId;
        });
        if (matches.length === 1) {
          port = matches[0]!;
        }
      }
      if (!port) {
        port = await serial.requestPort();
      }
      if (current.stop) return;
      closePort = await openSerialPortSafely(port, CARINA_SERIAL_OPTIONS);
      if (current.stop) return;
      saveGatePreference(GateStorageKey.Device, port.getInfo?.() ?? {});
      if (!port.readable) throw new Error("Cổng serial không có luồng dữ liệu đọc.");
      current.reader = port.readable.getReader();
      setConnected(true);
      setBusy(false);
      setCount(0);
      setLastRaw("");
      const stream = new CarinaReportStream();
      const decoder = new TextDecoder();
      while (!current.stop) {
        const { value, done } = await current.reader.read();
        if (done || current.stop) break;
        for (const raw of stream.push(decoder.decode(value, { stream: true }))) {
          if (!mounted.current || current.stop) break;
          setLastRaw(raw);
          const report = parseCarinaReport(raw);
          if (report) {
            setCount((n) => n + 1);
            callback.current(report.epc);
          } else {
            setError(
              "Nhận được bản tin chưa hỗ trợ hoặc sai độ dài EPC. Kiểm tra dữ liệu gốc bên dưới.",
            );
          }
        }
      }
    } catch (e) {
      if (
        mounted.current &&
        !current.stop &&
        !(e instanceof DOMException && e.name === "NotFoundError")
      ) {
        setError(
          e instanceof SerialPortBusyError
            ? e.message
            : `Không đọc được thiết bị: ${e instanceof Error ? e.message : String(e)}. Đóng cổng trong Hercules/Reader@Express trước khi kết nối.`,
        );
      }
    } finally {
      current.reader?.releaseLock();
      try {
        await closePort?.();
      } catch (e) {
        if (mounted.current) setError(`Không đóng được cổng: ${String(e)}`);
      }
      if (session.current === current) session.current = null;
      if (mounted.current) {
        setConnected(false);
        setBusy(false);
      }
      resolveDone();
    }
  }

  async function disconnect() {
    const current = session.current;
    if (!current) return;
    setBusy(true);
    current.stop = true;
    try {
      await current.reader?.cancel();
    } catch (e) {
      setError(`Không dừng được luồng đọc: ${String(e)}`);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void (connected ? disconnect() : connect())}
        >
          {busy ? "Đang xử lý…" : connected ? "Ngắt kết nối thiết bị" : "Kết nối thiết bị USB"}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {connected
            ? `Đã mở cổng · ${count} lượt đọc${count === 0 ? " · Đang chờ thẻ" : ""}`
            : "Chưa kết nối"}
        </span>
      </div>
      {lastRaw && <p className="break-all font-mono text-xs">Dữ liệu gốc: {lastRaw}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
