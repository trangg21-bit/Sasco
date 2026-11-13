import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";
import { TOAST_DURATION_MS, TOAST_POSITION } from "@/constants/toast.constants";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * Thông báo nổi: không icon, màu nền theo trạng thái (thành công / lỗi / cảnh báo / thông tin), nằm góc dưới
 * và có thanh đếm ngược chạy hết thì thông báo tự tắt. Kiểu dáng nằm trong styles.css (`[data-sonner-toast]`).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position={TOAST_POSITION}
      duration={TOAST_DURATION_MS}
      closeButton
      style={{ "--toast-duration": `${TOAST_DURATION_MS}ms` } as CSSProperties}
      {...props}
    />
  );
};

export { Toaster };
