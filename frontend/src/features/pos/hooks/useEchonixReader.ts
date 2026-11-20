import { useCallback, useEffect, useRef, useState } from "react";
import {
  ECHONIX_INVENTORY_COMMAND,
  ECHONIX_SERIAL_OPTIONS,
  EchonixFrameStream,
  parseEchonixInventoryFrame,
  type EchonixSerialPort,
} from "@/lib/echonix-reader";

interface EchonixSession {
  stop: boolean;
  port: EchonixSerialPort | null;
  reader: ReadableStreamDefaultReader<Uint8Array> | null;
  writer: WritableStreamDefaultWriter<Uint8Array> | null;
}

interface EchonixSerial {
  requestPort(): Promise<EchonixSerialPort>;
}

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function useEchonixReader(onEpcs: (epcs: string[]) => void) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<EchonixSession | null>(null);
  const onEpcsRef = useRef(onEpcs);
  onEpcsRef.current = onEpcs;

  const disconnect = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    session.stop = true;
    try {
      await session.reader?.cancel();
    } catch {
      // The read loop can already have released its lock.
    }
  }, []);

  const connect = useCallback(async () => {
    if (sessionRef.current) return;
    if (typeof navigator === "undefined" || !("serial" in navigator) || !window.isSecureContext) {
      setError("Cần dùng Chrome hoặc Edge tại localhost để kết nối đầu đọc RFID.");
      return;
    }

    const serial = (navigator as Navigator & { serial?: EchonixSerial }).serial;
    if (!serial) {
      setError("Trình duyệt không cung cấp Web Serial.");
      return;
    }

    const session: EchonixSession = { stop: false, port: null, reader: null, writer: null };
    sessionRef.current = session;
    setConnecting(true);
    setError(null);

    try {
      session.port = await serial.requestPort();
      if (session.stop) return;
      await session.port.open(ECHONIX_SERIAL_OPTIONS);
      if (!session.port.readable || !session.port.writable) {
        throw new Error("Cổng RFID không hỗ trợ đọc/ghi serial.");
      }
      session.reader = session.port.readable.getReader();
      session.writer = session.port.writable.getWriter();
      setConnected(true);
      setConnecting(false);

      const frames = new EchonixFrameStream();
      const seen = new Map<string, number>();
      void (async () => {
        try {
          while (!session.stop) {
            await session.writer!.write(ECHONIX_INVENTORY_COMMAND);
            let receivedInventoryReply = false;
            while (!session.stop && !receivedInventoryReply) {
              const { value, done } = await session.reader!.read();
              if (done) break;
              for (const frame of frames.push(value ?? new Uint8Array(0))) {
                if (frame[2] !== 0x01) continue;
                receivedInventoryReply = true;
                const reportedEpcs = [...new Set(parseEchonixInventoryFrame(frame))];
                const reportedThisRound = new Set(reportedEpcs);
                for (const [epc, missedRounds] of seen) {
                  if (reportedThisRound.has(epc)) {
                    seen.set(epc, 0);
                  } else if (missedRounds + 1 >= 5) {
                    seen.delete(epc);
                  } else {
                    seen.set(epc, missedRounds + 1);
                  }
                }

                const epcs = reportedEpcs.filter((epc) => !seen.has(epc));
                for (const epc of epcs) seen.set(epc, 0);
                if (epcs.length) onEpcsRef.current(epcs);
              }
            }
            if (!receivedInventoryReply) break;
            await sleep(80);
          }
        } catch (cause) {
          if (!session.stop) {
            setError(cause instanceof Error ? cause.message : "Lỗi đọc dữ liệu từ đầu đọc RFID.");
          }
        } finally {
          session.stop = true;
          session.reader?.releaseLock();
          session.writer?.releaseLock();
          try {
            await session.port?.close();
          } catch {
            // The browser may have already closed a disconnected USB serial port.
          }
          if (sessionRef.current === session) sessionRef.current = null;
          setConnected(false);
          setConnecting(false);
        }
      })();
    } catch (cause) {
      session.stop = true;
      try {
        await session.port?.close();
      } catch {
        // Ignore cleanup errors after an unsuccessful open.
      }
      if (sessionRef.current === session) sessionRef.current = null;
      setConnected(false);
      setConnecting(false);
      if (!(cause instanceof DOMException && cause.name === "NotFoundError")) {
        setError(
          (cause instanceof Error ? cause.message : "Không kết nối được đầu đọc.") +
            " Đóng demo Echonix hoặc tab khác đang giữ COM3 rồi thử lại.",
        );
      }
    }
  }, []);

  useEffect(() => () => { void disconnect(); }, [disconnect]);

  return { connected, connecting, error, connect, disconnect };
}
