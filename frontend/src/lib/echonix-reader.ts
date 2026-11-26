export const ECHONIX_SERIAL_OPTIONS = {
  baudRate: 115200,
  dataBits: 8,
  stopBits: 1,
  parity: "none",
  flowControl: "none",
} as const;

export const ECHONIX_INVENTORY_COMMAND = new Uint8Array([0xaa, 0x06, 0x01, 0x05, 0x01, 0xee]);

export interface EchonixSerialPort {
  getInfo?(): { usbVendorId?: number; usbProductId?: number };
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: typeof ECHONIX_SERIAL_OPTIONS): Promise<void>;
  close(): Promise<void>;
}

export interface EchonixSerial extends EventTarget {
  getPorts(): Promise<EchonixSerialPort[]>;
  requestPort(options?: unknown): Promise<EchonixSerialPort>;
}

/** Collects complete BB/length/.../FF response frames from fragmented serial reads. */
export class EchonixFrameStream {
  private pending = new Uint8Array(0);

  push(chunk: Uint8Array): Uint8Array[] {
    const joined = new Uint8Array(this.pending.length + chunk.length);
    joined.set(this.pending);
    joined.set(chunk, this.pending.length);
    this.pending = joined;

    const frames: Uint8Array[] = [];
    while (this.pending.length >= 2) {
      const start = this.pending.indexOf(0xbb);
      if (start < 0) {
        this.pending = new Uint8Array(0);
        break;
      }
      if (start > 0) this.pending = this.pending.slice(start);
      if (this.pending.length < 2) break;

      const length = this.pending[1]!;
      if (length < 4) {
        this.pending = this.pending.slice(1);
        continue;
      }
      if (this.pending.length < length) break;
      if (this.pending[length - 1] !== 0xff) {
        this.pending = this.pending.slice(1);
        continue;
      }
      frames.push(this.pending.slice(0, length));
      this.pending = this.pending.slice(length);
    }
    return frames;
  }
}

/** Extract EPC only; the two-byte Gen2 PC word is not part of SASCO's RFID key. */
export function parseEchonixInventoryFrame(frame: Uint8Array): string[] {
  if (frame.length < 5 || frame[0] !== 0xbb || frame[2] !== 0x01 || frame[frame.length - 1] !== 0xff) return [];

  const tagCount = frame[3]!;
  const epcs: string[] = [];
  let offset = 4;
  const payloadEnd = frame.length - 1;

  for (let index = 0; index < tagCount; index++) {
    if (offset + 2 > payloadEnd) return [];
    const pc = (frame[offset]! << 8) | frame[offset + 1]!;
    offset += 2;
    const epcByteLength = ((pc >>> 11) & 0x1f) * 2;
    if (epcByteLength === 0 || offset + epcByteLength > payloadEnd) return [];

    let epc = "";
    for (let byteIndex = offset; byteIndex < offset + epcByteLength; byteIndex++) {
      epc += frame[byteIndex]!.toString(16).padStart(2, "0");
    }
    epcs.push(epc.toUpperCase());
    offset += epcByteLength;
  }

  return offset === payloadEnd ? epcs : [];
}
