const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Mở cổng WebSerial an toàn: nếu cổng vẫn đang mở từ session trước (ví dụ khi
 * đổi kho hoặc unmount/remount nhanh), đóng cổng cũ trước khi mở lại.
 */
export async function openSerialPortSafely<
  T extends {
    readable?: unknown;
    writable?: unknown;
    open: (options: O) => Promise<void>;
    close: () => Promise<void>;
  },
  O,
>(port: T, options: O): Promise<void> {
  if (port.readable || port.writable) {
    await port.close().catch(() => {});
    await sleep(50);
  }
  try {
    await port.open(options);
  } catch (error) {
    if (error instanceof DOMException && error.name === "InvalidStateError") {
      await port.close().catch(() => {});
      await sleep(100);
      await port.open(options);
      return;
    }
    throw error;
  }
}
