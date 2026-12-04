import { describe, expect, it, vi } from "vitest";
import { openSerialPortSafely, SerialPortBusyError } from "@/lib/serial-port";

describe("openSerialPortSafely", () => {
  it("đóng cổng cũ trước khi mở nếu port vẫn còn readable/writable", async () => {
    const order: string[] = [];
    const port = {
      readable: { locked: false } as { locked: boolean } | null,
      writable: null,
      close: vi.fn(async () => {
        order.push("close");
        port.readable = null;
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

describe("serial port ownership", () => {
  it("blocks another caller until the owner has finished closing the port", async () => {
    let finishClose!: () => void;
    const port = {
      open: vi.fn(async () => {}),
      close: vi.fn(() => new Promise<void>(resolve => { finishClose = resolve; })),
    };

    const opening = openSerialPortSafely(port, { baudRate: 115200 });
    await expect(openSerialPortSafely(port, { baudRate: 9600 })).rejects.toBeInstanceOf(SerialPortBusyError);
    const close = await opening;
    expect(port.close).not.toHaveBeenCalled();

    const closing = close();
    await expect(openSerialPortSafely(port, { baudRate: 9600 })).rejects.toBeInstanceOf(SerialPortBusyError);
    finishClose();
    await closing;
    await close();

    expect(port.close).toHaveBeenCalledOnce();
    await openSerialPortSafely(port, { baudRate: 9600 });
    expect(port.open).toHaveBeenCalledTimes(2);
    expect(port.open).toHaveBeenLastCalledWith({ baudRate: 9600 });
  });

  it("leaves an existing locked reader alone", async () => {
    const port = {
      readable: { locked: true },
      open: vi.fn(),
      close: vi.fn(),
    };

    await expect(openSerialPortSafely(port, { baudRate: 115200 })).rejects.toBeInstanceOf(SerialPortBusyError);
    expect(port.open).not.toHaveBeenCalled();
    expect(port.close).not.toHaveBeenCalled();
  });
});
