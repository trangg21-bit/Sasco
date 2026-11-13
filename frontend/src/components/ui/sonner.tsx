import type { CSSProperties } from "react";
import { CircleAlert, CircleCheck, CircleX, Info } from "lucide-react";
import { Toaster as Sonner } from "sonner";
import { TOAST_DURATION_MS, TOAST_POSITION } from "@/constants/toast.constants";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * Thông báo nổi: màu theo trạng thái (thành công / lỗi / cảnh báo / thông tin), nằm góc dưới, cao hơn mặc định
 * và có thanh đếm ngược chạy hết thì thông báo tự tắt. Kiểu dáng nằm trong styles.css (`[data-sonner-toast]`).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position={TOAST_POSITION}
      duration={TOAST_DURATION_MS}
      closeButton
      icons={{
        success: <CircleCheck className="size-5" />,
        error: <CircleX className="size-5" />,
        warning: <CircleAlert className="size-5" />,
        info: <Info className="size-5" />,
      }}
      style={{ "--toast-duration": `${TOAST_DURATION_MS}ms` } as CSSProperties}
      {...props}
    />
  );
};

export { Toaster };
