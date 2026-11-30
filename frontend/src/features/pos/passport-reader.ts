import { ensurePassportReader, PassportReaderConnection } from "./passport-reader-connection";

export interface ParsedPassport {
  passengerName: string;
  passportNumber: string;
  passportExpiry: string;
  passportIssueDate?: string;
  portraitImage?: string;
  dateOfBirth?: string;
  gender?: string;
  nationality: string;
  isExpired: boolean;
}
const CountryLabel: Record<string, string> = { VNM: "Việt Nam" };
const GenderLabel: Record<string, string> = { M: "Nam", F: "Nữ", "<": "Không xác định" };
const MRZ = { PassportPrefix: "P", Filler: "<", Weights: [7, 3, 1] } as const;

function checkDigit(value: string, digit: string) {
  const sum = [...value].reduce((sum, character, index) => {
    const number =
      character === MRZ.Filler
        ? 0
        : /[0-9]/.test(character)
          ? Number(character)
          : character.charCodeAt(0) - 55;
    return sum + number * MRZ.Weights[index % MRZ.Weights.length]!;
  }, 0);
  if (!/^[0-9]$/.test(digit) || sum % 10 !== Number(digit))
    throw new Error("MRZ sai mã kiểm tra. Hãy đặt lại hộ chiếu và quét lại.");
}
function mrzDate(value: string, birth: boolean, today: string) {
  if (!/^\d{6}$/.test(value)) throw new Error("Ngày trên MRZ không đầy đủ; vui lòng nhập tay.");
  const currentYear = Number(today.slice(0, 4));
  let year = Math.floor(currentYear / 100) * 100 + Number(value.slice(0, 2));
  const suffix = `-${value.slice(2, 4)}-${value.slice(4, 6)}`;
  if (birth && `${year}${suffix}` > today) year -= 100;
  if (!birth && year - currentYear > 50) year -= 100;
  if (!birth && currentYear - year > 50) year += 100;
  const date = `${year}${suffix}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date)
    throw new Error("Ngày trên MRZ không hợp lệ. Hãy quét lại hoặc nhập tay.");
  return date;
}
export function parsePassportMrz(raw: string, now = new Date()): ParsedPassport {
  const mrz = raw.replace(/[\r\n]/g, "").trim();
  if (!/^[A-Z0-9<]{88}$/.test(mrz) || !mrz.startsWith(MRZ.PassportPrefix))
    throw new Error(
      "Chưa nhận được MRZ hộ chiếu 2 dòng × 44 ký tự. Hãy quét đúng trang thông tin.",
    );
  const first = mrz.slice(0, 44),
    second = mrz.slice(44);
  checkDigit(second.slice(0, 9), second.charAt(9));
  checkDigit(second.slice(13, 19), second.charAt(19));
  checkDigit(second.slice(21, 27), second.charAt(27));
  const optional = second.slice(28, 42);
  if (!(second.charAt(42) === MRZ.Filler && /^<+$/.test(optional)))
    checkDigit(optional, second.charAt(42));
  checkDigit(second.slice(0, 10) + second.slice(13, 20) + second.slice(21, 43), second.charAt(43));
  const passengerName = first.slice(5).replace(/</g, " ").replace(/\s+/g, " ").trim();
  const passportNumber = second.slice(0, 9).replace(/<+$/, "");
  const nationalityCode = second.slice(10, 13);
  if (!passengerName || !passportNumber || !/^[A-Z]{3}$/.test(nationalityCode))
    throw new Error("MRZ thiếu tên, số hộ chiếu hoặc quốc tịch. Hãy quét lại.");
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const passportExpiry = mrzDate(second.slice(21, 27), false, today);
  return {
    passengerName,
    passportNumber,
    passportExpiry,
    dateOfBirth: mrzDate(second.slice(13, 19), true, today),
    gender: GenderLabel[second.charAt(20)],
    nationality: CountryLabel[nationalityCode] ?? nationalityCode,
    isExpired: passportExpiry < today,
  };
}
export async function scanPassport(signal: AbortSignal): Promise<ParsedPassport> {
  await ensurePassportReader(signal);
  let response: Response;
  try {
    response = await fetch(PassportReaderConnection.BaseUrl + PassportReaderConnection.ScanRoute, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal,
      cache: "no-store",
      credentials: "omit",
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(
      "Mất kết nối dịch vụ đọc hộ chiếu. Cho phép trình duyệt truy cập mạng cục bộ nếu được hỏi.",
    );
  }
  const body: unknown = await response.json();
  if (!response.ok)
    throw new Error(
      typeof body === "object" &&
        body !== null &&
        "message" in body &&
        typeof body.message === "string"
        ? body.message
        : "Đầu đọc báo lỗi. Hãy thử quét lại.",
    );
  if (typeof body !== "object" || body === null || !("mrz" in body) || typeof body.mrz !== "string")
    throw new Error("Chương trình đầu đọc trả dữ liệu không hợp lệ.");
  const parsed = parsePassportMrz(body.mrz);
  const passportIssueDate = "issueDate" in body ? parseChipIssueDate(body.issueDate) : undefined;
  const portraitImage =
    "portraitImage" in body && typeof body.portraitImage === "string" && body.portraitImage.startsWith("data:image/")
      ? body.portraitImage
      : undefined;
  return {
    ...parsed,
    ...(passportIssueDate ? { passportIssueDate } : {}),
    ...(portraitImage ? { portraitImage } : {}),
  };
}

export function parseChipIssueDate(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return undefined;
}
