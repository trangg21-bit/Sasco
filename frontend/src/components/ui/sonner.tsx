import type { CSSProperties, ReactNode } from "react";
import { Toaster as Sonner } from "sonner";
import { TOAST_DURATION_MS, TOAST_POSITION } from "@/constants/toast.constants";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * Biểu tượng tự vẽ trên lưới 16×16, mỗi nét đối xứng quanh tâm (8, 8) nên luôn nằm chính giữa vòng tròn.
 * Biểu tượng lucide (dấu tích, tam giác cảnh báo…) lệch tâm quang học khi đặt trong vòng tròn nhỏ.
 */
const Glyph = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
);

/**
 * Thông báo nổi: thẻ gọn có biểu tượng tròn màu theo trạng thái (thành công / lỗi / cảnh báo / thông tin), nằm góc dưới
 * và tự tắt sau `TOAST_DURATION_MS`. Kiểu dáng nằm trong styles.css (`[data-sonner-toast]`).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position={TOAST_POSITION}
      duration={TOAST_DURATION_MS}
      closeButton
      icons={{
        // Kích thước, độ đậm nét và căn giữa của biểu tượng nằm trong styles.css (`[data-icon] > svg`).
        success: (
          <Glyph>
            <path d="M4.25 8.4 6.9 11l4.85-5.75" />
          </Glyph>
        ),
        error: (
          <Glyph>
            <path d="m5.25 5.25 5.5 5.5m0-5.5-5.5 5.5" />
          </Glyph>
        ),
        warning: (
          <Glyph>
            <path d="M8 4.25v4.5M8 11.5h.01" />
          </Glyph>
        ),
        info: (
          <Glyph>
            <path d="M8 7.25v4.5M8 4.5h.01" />
          </Glyph>
        ),
      }}
      style={{ "--width": "22rem" } as CSSProperties}
      {...props}
    />
  );
};

export { Toaster };
