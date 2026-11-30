import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/app/AuthProvider";
import {
  ECHONIX_INVENTORY_COMMAND,
  ECHONIX_SERIAL_OPTIONS,
  EchonixFrameStream,
  parseEchonixInventoryFrame,
  type EchonixSerial,
  type EchonixSerialPort,
} from "@/lib/echonix-reader";
import { openSerialPortSafely } from "@/lib/serial-port";
import {
  PosStorageKey,
  posPreferenceKey,
  readPosPreference,
  savePosPreference,
  forgetPosPreference,
} from "../pos-preferences";

interface EchonixSession {
  stop: boolean;
  port: EchonixSerialPort | null;
  reader: ReadableStreamDefaultReader<Uint8Array> | null;
  writer: WritableStreamDefaultWriter<Uint8Array> | null;
  done: Promise<void>;
}

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function useEchonixReader(onEpcs: (epcs: string[]) => void) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<EchonixSession | null>(null);
  const mountedRef = useRef(true);
  const onEpcsRef = useRef(onEpcs);
  onEpcsRef.current = onEpcs;

  const auth = useAuth();
  const preferenceKey = posPreferenceKey(PosStorageKey.RfidDevice, auth.user?.id);

  const isSupported =
    typeof navigator !== "undefined" &&
    "serial" in navigator &&
    (typeof window !== "undefined" ? window.isSecureContext : false);

  const stopSession = useCallback(async () => {
    const session = sessionRef.current;
    if (session) {
      session.stop = true;
      try {
        await session.reader?.cancel();
      } catch {
        // Read loop can already have released its lock
      }
      await session.done;
      if (sessionRef.current === session) sessionRef.current = null;
    }
    if (mountedRef.current) {
      setConnected(false);
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(
    async (forget = true, manual = false) => {
      if (forget) {
        forgetPosPreference(preferenceKey);
      }
      await stopSession();
      if (manual) {
        toast.info("Đã ngắt kết nối đầu đọc RFID tại bàn.");
      }
    },
    [preferenceKey, stopSession],
  );

  const connect = useCallback(async (restore = false) => {
    // Nếu đang kết nối hoặc đang mở cổng thì không mở chồng chéo
    if (sessionRef.current && !sessionRef.current.stop) return;

    // Chờ session cũ đóng cổng hoàn toàn trước khi mở lại
    if (sessionRef.current) {
      await stopSession();
    }

    if (!isSupported) {
      const msg = "Cần dùng Chrome hoặc Edge tại localhost/HTTPS để kết nối đầu đọc RFID.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const serial = (navigator as Navigator & { serial?: EchonixSerial }).serial;
    if (!serial) {
      const msg = "Trình duyệt không cung cấp Web Serial API.";
      setError(msg);
      toast.error(msg);
      return;
    }

    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    const session: EchonixSession = { stop: false, port: null, reader: null, writer: null, done };
    sessionRef.current = session;
    setConnecting(true);
    setError(null);

    let port: EchonixSerialPort | null = null;
    let opened = false;
    let handedOffToLoop = false;

    try {
      const saved = readPosPreference(preferenceKey);
      const info = saved && typeof saved === "object"
        ? saved as { usbVendorId?: number; usbProductId?: number }
        : null;
      const availablePorts = info ? await serial.getPorts() : [];
      const matches = availablePorts.filter((candidate) => {
        const actual = candidate.getInfo?.() ?? {};
        return actual.usbVendorId === info?.usbVendorId && actual.usbProductId === info?.usbProductId;
      });

      if (matches.length === 1) {
        port = matches[0]!;
      } else if (!restore) {
        port = await serial.requestPort();
      } else {
        session.stop = true;
        sessionRef.current = null;
        if (mountedRef.current) setConnecting(false);
        return;
      }

      session.port = port;
      if (session.stop) return;

      await openSerialPortSafely(port, ECHONIX_SERIAL_OPTIONS);
      opened = true;
      if (session.stop) return;

      // Lưu thông tin thiết bị vào localStorage
      savePosPreference(preferenceKey, port.getInfo?.() ?? {});

      if (!port.readable || !port.writable) {
        throw new Error("Cổng RFID không hỗ trợ đọc/ghi serial.");
      }
      session.reader = port.readable.getReader();
      session.writer = port.writable.getWriter();
      if (mountedRef.current) {
        setConnected(true);
        setConnecting(false);
        setError(null);
        toast.success("Đã kết nối đầu đọc RFID tại bàn (Echonix) thành công!");
      }

      const frames = new EchonixFrameStream();
      const seen = new Map<string, number>();

      handedOffToLoop = true;
      void (async () => {
        try {
          while (!session.stop) {
            await session.writer!.write(ECHONIX_INVENTORY_COMMAND);
            let receivedInventoryReply = false;
            while (!session.stop && !receivedInventoryReply) {
              const { value, done: readDone } = await session.reader!.read();
              if (readDone) break;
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
          if (!session.stop && mountedRef.current) {
            setError(cause instanceof Error ? cause.message : "Lỗi đọc dữ liệu từ đầu đọc RFID.");
          }
        } finally {
          session.stop = true;
          session.reader?.releaseLock();
          session.writer?.releaseLock();
          try {
            if (opened) await session.port?.close();
          } catch {
            // The browser may have already closed a disconnected USB serial port.
          }
          if (sessionRef.current === session) sessionRef.current = null;
          if (mountedRef.current) {
            setConnected(false);
            setConnecting(false);
          }
          resolveDone();
        }
      })();
    } catch (cause) {
      session.stop = true;
      try {
        if (opened) await session.port?.close();
      } catch {
        // Ignore cleanup errors
      }
      if (sessionRef.current === session) sessionRef.current = null;
      if (mountedRef.current) {
        setConnected(false);
        setConnecting(false);
      }
      if (cause instanceof DOMException && cause.name === "NotFoundError") {
        const msg = "Chưa chọn cổng hoặc không tìm thấy đầu đọc RFID bàn. Vui lòng cắm cáp USB thiết bị và thử lại.";
        if (mountedRef.current) {
          setError(msg);
        }
        toast.error(msg);
      } else {
        const message = cause instanceof Error ? cause.message : "Không kết nối được đầu đọc.";
        const fullMsg = `${message} (Hãy kiểm tra cáp USB hoặc tắt ứng dụng/tab khác đang giữ cổng COM)`;
        if (mountedRef.current) {
          setError(fullMsg);
        }
        toast.error(fullMsg);
      }
    } finally {
      if (!handedOffToLoop) {
        if (opened && session.port) {
          try {
            await session.port.close();
          } catch {
            // Ignore cleanup errors
          }
        }
        if (sessionRef.current === session) sessionRef.current = null;
        resolveDone();
      }
    }
  }, [isSupported, preferenceKey, stopSession]);

  useEffect(() => {
    if (!isSupported || !preferenceKey || !readPosPreference(preferenceKey)) return;
    void connect(true);

    const serial = (navigator as Navigator & { serial?: EchonixSerial }).serial;
    if (!serial || !("addEventListener" in serial)) return;
    const handlePortConnected = () => {
      if (readPosPreference(preferenceKey)) void connect(true);
    };
    serial.addEventListener("connect", handlePortConnected);
    return () => serial.removeEventListener("connect", handlePortConnected);
  }, [connect, isSupported, preferenceKey]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Không tự ngắt khi re-render/chuyển trang
    };
  }, []);

  return { connected, connecting, error, connect, disconnect };
}
