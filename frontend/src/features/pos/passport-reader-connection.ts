export const PassportReaderConnection = {
  BaseUrl: "http://127.0.0.1:18765",
  HealthRoute: "/health",
  LaunchUrl: "sasco-passport://start",
  Version: "2",
} as const;

async function checkReader(signal: AbortSignal): Promise<boolean> {
  signal.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 600);
  try {
    const response = await fetch(
      PassportReaderConnection.BaseUrl + PassportReaderConnection.HealthRoute,
      {
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
      },
    );
    if (!response.ok) return false;
    const body: unknown = await response.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("available" in body) ||
      body.available !== true
    )
      return false;
    if (!("version" in body) || body.version !== PassportReaderConnection.Version)
      throw new ReaderUpdateRequired();
    return true;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ReaderUpdateRequired) throw error;
    return false;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

class ReaderUpdateRequired extends Error {
  constructor() {
    super("Đầu đọc đang chạy phiên bản cũ. Đóng chương trình đầu đọc cũ rồi bấm quét lại.");
  }
}

function pause(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, 200);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function ensurePassportReader(
  signal: AbortSignal,
  launch = () => window.location.assign(PassportReaderConnection.LaunchUrl),
) {
  if (await checkReader(signal)) return;
  signal.throwIfAborted();
  // Called only from the Scan button gesture; no auto-launch on page load or dialog mount.
  try {
    launch();
  } catch {
    throw new Error(
      "Chưa mở được đầu đọc. Hãy cho phép trình duyệt mở SASCO Passport Reader và thử lại.",
    );
  }
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    await pause(signal);
    if (await checkReader(signal)) return;
  }
  throw new Error(
    "Chưa kết nối được đầu đọc. Hãy chọn Mở SASCO Passport Reader nếu trình duyệt hỏi. Nếu máy chưa được thiết lập, cần cài bộ hỗ trợ quét một lần.",
  );
}
