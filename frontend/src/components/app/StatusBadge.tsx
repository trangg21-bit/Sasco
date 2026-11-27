import { cn } from "@/lib/utils";
import { AdminStatus } from "@/lib/admin-api";

export type Tone ="success" | "warning" | "danger" | "info" | "neutral" | "brand";
const toneClass: Record<Tone, string> = {
  success: "bg-success-soft text-success ring-success/20",
  warning: "bg-warning-soft text-warning ring-warning/25",
  danger: "bg-danger-soft text-destructive ring-destructive/20",
  info: "bg-info-soft text-info ring-info/20",
  brand: "bg-primary-soft text-primary ring-primary/15",
  neutral: "bg-muted text-muted-foreground ring-border",
};

const statusTone: Record<string, Tone> = {
  "Đủ hàng": "success",
  "Sắp hết": "warning",
  "Hết hàng": "danger",
  Nháp: "neutral",
  "Chờ duyệt": "warning",
  "Đã duyệt": "info",
  "Đang vận chuyển": "brand",
  "Đang kiểm": "brand",
  "Hoàn tất": "success",
  "Đã hủy": "danger",
  "Hủy": "danger",
  "Đang kinh doanh": "success",
  [AdminStatus.Suspended]: "warning",
  "Ngừng kinh doanh": "neutral",
  "Đang hợp tác": "success",
  "Tạm dừng": "neutral",
  [AdminStatus.Active]: "success",
  [AdminStatus.Locked]: "neutral",
  [AdminStatus.SystemGroup]: "brand",
  [AdminStatus.CustomGroup]: "neutral",
  "Đã thanh toán": "success",
  "Chưa thanh toán": "danger",
  "Đang tạo đơn": "warning",
  "Lưu nháp": "warning",
  "Chờ thanh toán": "info",
  "Thành công": "success",
  "Bị từ chối": "danger",
  "Thất bại": "danger",
  "Đang xử lý": "warning",
  "Tem ngoài hệ thống": "neutral",
  "Kho khác": "info",
  "Chưa xác minh": "warning",
  "Chờ xử lý": "danger",
  "Đã tiếp nhận": "warning",
  "Đã xử lý": "success",
};

export function StatusBadge({
  status,
  className,
  tone: forced,
}: {
  status: string;
  className?: string;
  tone?: Tone;
}) {
  const tone = forced ?? statusTone[status] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
        toneClass[tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {status}
    </span>
  );
}
