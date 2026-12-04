const claimedPorts = new WeakSet<object>();

export class SerialPortBusyError extends Error {
  constructor() {
    super("Cổng COM đang được sử dụng. Ngắt kết nối đầu đọc ở màn hình hoặc tab đang dùng cổng rồi thử lại.");
  }
}

function isInvalidState(error: unknown): boolean {
  return error instanceof DOMException && error.name === "InvalidStateError";
}

/** Reserve the port until the caller releases its stream locks and closes it. */
export async function openSerialPortSafely<O>(
  port: {
    readable?: { readonly locked: boolean } | null;
    writable?: { readonly locked: boolean } | null;
    open: (options: O) => Promise<void>;
    close: () => Promise<void>;
  },
  options: O,
): Promise<() => Promise<void>> {
  if (claimedPorts.has(port) || port.readable?.locked || port.writable?.locked) {
    throw new SerialPortBusyError();
  }
  claimedPorts.add(port);
  try {
    const wasOpen = Boolean(port.readable || port.writable);
    if (wasOpen) await port.close();
    try {
      await port.open(options);
    } catch (error) {
      if (!isInvalidState(error) || wasOpen) throw error;
      if (port.readable?.locked || port.writable?.locked) throw new SerialPortBusyError();
      await port.close();
      await port.open(options);
    }
  } catch (error) {
    claimedPorts.delete(port);
    if (isInvalidState(error)) throw new SerialPortBusyError();
    throw error;
  }

  let closing: Promise<void> | undefined;
  return () => closing ??= port.close().finally(() => claimedPorts.delete(port));
}
