import { describe, expect, it, vi } from "vitest";
import { openSerialPortSafely } from "@/lib/serial-port";

describe("openSerialPortSafely", () => {
  it("đóng cổng cũ trước khi mở nếu port vẫn còn readable/writable", async () => {
    const order: string[] = [];
    const port = {
      readable: {} as ReadableStream<Uint8Array>,
      writable: null,
      close: vi.fn(async () => {
        order.push("close");
        port.readable = null as unknown as ReadableStream<Uint8Array>;
      }),
      open: vi.fn(async () => {
        order.push("open");
      }),
    };

    await openSerialPortSafely(port, { baudRate: 115200 });

    expect(order).toEqual(["close", "open"]);
    expect(port.close).toHaveBeenCalledTimes(1);
    expect(port.open).toHaveBeenCalledTimes(1);
  });

  it("tự đóng và thử mở lại 1 lần khi gặp InvalidStateError (port already open)", async () => {
    let attempts = 0;
    const port = {
      readable: null,
      writable: null,
      close: vi.fn(async () => {}),
      open: vi.fn(async () => {
        attempts++;
        if (attempts === 1) {
          throw new DOMException("The port is already open.", "InvalidStateError");
        }
      }),
    };

    await openSerialPortSafely(port, { baudRate: 115200 });

    expect(port.close).toHaveBeenCalledTimes(1);
    expect(port.open).toHaveBeenCalledTimes(2);
  });

  it("ném lại lỗi nếu không phải InvalidStateError", async () => {
    const port = {
      readable: null,
      writable: null,
      close: vi.fn(async () => {}),
      open: vi.fn(async () => {
        throw new DOMException("Access denied.", "NetworkError");
      }),
    };

    await expect(openSerialPortSafely(port, { baudRate: 115200 })).rejects.toThrow("Access denied.");
    expect(port.close).not.toHaveBeenCalled();
  });
});
