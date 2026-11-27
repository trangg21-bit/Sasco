/** Carina HRD0800F-3 ASCII reports observed on COM11: >T + PC word + EPC + CRLF. */
export const CARINA_BAUD_RATES = [9600, 115200] as const;
export type CarinaBaudRate = (typeof CARINA_BAUD_RATES)[number];

export const CARINA_SERIAL_OPTIONS = {
  baudRate: CARINA_BAUD_RATES[0],
  dataBits: 8,
  stopBits: 1,
  parity: "none",
  flowControl: "none",
} as const;

export const CARINA_REPORT_PREFIX = ">T";
const PC_HEX_LENGTH = 4;
const MAX_LINE_LENGTH = 1024;

export interface CarinaReport {
  raw: string;
  pc: string;
  epc: string;
}

export function parseCarinaReport(raw: string): CarinaReport | null {
  const line = raw.trim();
  if (!line.startsWith(CARINA_REPORT_PREFIX)) return null;
  const payload = line.slice(CARINA_REPORT_PREFIX.length);
  if (!/^[0-9A-F]+$/i.test(payload) || payload.length < PC_HEX_LENGTH) return null;
  const pc = payload.slice(0, PC_HEX_LENGTH).toUpperCase();
  const epc = payload.slice(PC_HEX_LENGTH).toUpperCase();
  // EPC Gen2 PC bits 15..11 encode the EPC length in 16-bit words.
  const expectedLength = (Number.parseInt(pc, 16) >>> 11) * 4;
  if (!expectedLength || epc.length !== expectedLength || epc.length > 64) return null;
  return { raw: line, pc, epc };
}

/** Keeps partial frames across serial reads; never emits a truncated EPC. */
export class CarinaReportStream {
  private pending = "";
  push(chunk: string): string[] {
    const lines = (this.pending + chunk).split(/\r\n|[\r\n]/);
    this.pending = lines.pop() ?? "";
    if (this.pending.length > MAX_LINE_LENGTH) this.pending = "";
    return lines.filter((line) => line.length > 0 && line.length <= MAX_LINE_LENGTH);
  }
}

export interface CarinaSerialPort {
  getInfo(): { usbVendorId?: number; usbProductId?: number };
  readable: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
  open(options: Omit<typeof CARINA_SERIAL_OPTIONS, "baudRate"> & { baudRate: CarinaBaudRate }): Promise<void>;
  close(): Promise<void>;
}

export interface CarinaSerial {
  getPorts(): Promise<CarinaSerialPort[]>;
  requestPort(): Promise<CarinaSerialPort>;
}
