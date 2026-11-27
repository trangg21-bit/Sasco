const DEFAULT_READER_URL = "http://127.0.0.1:18765";

export const PassportReaderConnection = {
  BaseUrl: (import.meta.env["VITE_PASSPORT_READER_URL"] || DEFAULT_READER_URL).replace(/\/+$/, ""),
  HealthRoute: "/health",
  ConnectRoute: "/connect",
  ScanRoute: "/scan",
  Version: "4",
} as const;

export const PassportServiceStatus = {
  Checking: "checking",
  Connected: "connected",
  Disconnected: "disconnected",
  Offline: "offline",
  UpdateRequired: "update_required",
} as const;
export type PassportServiceStatus = (typeof PassportServiceStatus)[keyof typeof PassportServiceStatus];

export const PassportStatusLabel: Record<PassportServiceStatus, string> = {
  [PassportServiceStatus.Checking]: "Đang kiểm tra máy đọc hộ chiếu",
  [PassportServiceStatus.Connected]: "Đã kết nối máy đọc hộ chiếu",
  [PassportServiceStatus.Disconnected]: "Chưa nhận máy đọc hộ chiếu. Kiểm tra cổng USB.",
  [PassportServiceStatus.Offline]: "Không truy cập được dịch vụ đọc hộ chiếu trên máy thu ngân.",
  [PassportServiceStatus.UpdateRequired]: "Cần cập nhật dịch vụ đọc hộ chiếu trên máy thu ngân.",
};

export async function checkPassportReader(
  signal: AbortSignal,
  connect = false,
): Promise<PassportServiceStatus> {
  signal.throwIfAborted();
  try {
    const response = await fetch(
      PassportReaderConnection.BaseUrl + (connect ? PassportReaderConnection.ConnectRoute : PassportReaderConnection.HealthRoute),
      {
        ...(connect ? { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" } : {}),
        signal: AbortSignal.any([signal, AbortSignal.timeout(connect ? 5000 : 1000)]),
        cache: "no-store",
        credentials: "omit",
      },
    );
    if (connect && (response.status === 404 || response.status === 405)) {
      const status = await checkPassportReader(signal);
      return status === PassportServiceStatus.UpdateRequired ? status : PassportServiceStatus.Offline;
    }
    if (!response.ok) return PassportServiceStatus.Offline;
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || !("available" in body))
      return PassportServiceStatus.Offline;
    if (!("version" in body) || body.version !== PassportReaderConnection.Version)
      return PassportServiceStatus.UpdateRequired;
    return body.available === true
      ? PassportServiceStatus.Connected
      : PassportServiceStatus.Disconnected;
  } catch {
    signal.throwIfAborted();
    return PassportServiceStatus.Offline;
  }
}

export async function ensurePassportReader(signal: AbortSignal) {
  const status = await checkPassportReader(signal);
  if (status !== PassportServiceStatus.Connected) throw new Error(PassportStatusLabel[status]);
}
