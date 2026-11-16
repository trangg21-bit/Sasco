import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Đơn vị tiền hiển thị cuối ô nhập. */
const CURRENCY_SYMBOL = "₫";
/** Dấu phân cách hàng nghìn theo cách viết tiền Việt Nam: 1.000.000 */
const THOUSANDS_SEPARATOR = ".";

/** 1000000 → "1.000.000". Không phụ thuộc dữ liệu locale của trình duyệt. */
export function formatMoneyDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS_SEPARATOR);
}

/** Chuỗi người dùng gõ / dán → chỉ giữ chữ số, bỏ số 0 đứng đầu ("007" → "7"). */
const toDigits = (text: string) => text.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");

export type MoneyInputProps = {
  /** Số tiền (đồng, số nguyên); null = để trống */
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  id?: string;
  placeholder?: string | undefined;
  disabled?: boolean;
  invalid?: boolean;
  /** Giá trị lớn nhất: chặn gõ thêm khi vượt số chữ số của giá trị này */
  max?: number | undefined;
  /** Ô thấp (h-8) dùng trong ô bảng */
  compact?: boolean;
  /** Ô tự giãn theo độ dài số đang gõ (dùng với `style.minWidth` / `maxWidth`), thay vì chiếm hết chiều ngang */
  fit?: boolean;
  style?: CSSProperties | undefined;
  className?: string | undefined;
};

/**
 * Ô nhập tiền Việt Nam dùng chung: tự thêm dấu chấm phân cách hàng nghìn khi gõ / dán (1.000.000), chỉ nhận chữ số,
 * hiện ký hiệu ₫ cuối ô, căn phải. Giá trị trả ra là số nguyên (hoặc null khi để trống), nên dùng được với
 * `validation.min / max` của form. Con trỏ giữ nguyên vị trí sau khi định dạng lại.
 */
export function MoneyInput({
  value,
  onChange,
  id,
  placeholder,
  disabled,
  invalid,
  max,
  compact,
  fit,
  style,
  className,
}: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  /** Số chữ số nằm trước con trỏ sau lần gõ gần nhất, để đặt lại con trỏ khi chuỗi đã được định dạng lại */
  const digitsBeforeCaret = useRef<number | null>(null);
  const text = value == null ? "" : formatMoneyDigits(String(Math.trunc(value)));
  const maxDigits = max != null ? String(Math.trunc(max)).length : null;

  useLayoutEffect(() => {
    const input = inputRef.current;
    const target = digitsBeforeCaret.current;
    digitsBeforeCaret.current = null;
    if (!input || target === null || document.activeElement !== input) return;
    let seen = 0;
    let position = 0;
    while (position < input.value.length && seen < target) {
      if (/\d/.test(input.value[position]!)) seen++;
      position++;
    }
    input.setSelectionRange(position, position);
  }, [text]);

  return (
    <div
      style={style}
      className={cn(
        "flex items-center gap-1.5 rounded-xl border border-input bg-card px-3 text-sm shadow-sm transition-colors focus-within:ring-1 focus-within:ring-ring",
        compact ? "h-8" : "h-10",
        fit ? "w-fit" : "w-full",
        disabled && "cursor-not-allowed opacity-50",
        invalid && "border-destructive",
        className,
      )}
    >
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        disabled={disabled ?? false}
        aria-invalid={invalid || undefined}
        placeholder={placeholder ?? "0"}
        onChange={(e) => {
          const raw = e.target.value;
          const digits = toDigits(raw);
          if (maxDigits !== null && digits.length > maxDigits) return;
          digitsBeforeCaret.current = toDigits(
            raw.slice(0, e.target.selectionStart ?? raw.length),
          ).length;
          onChange(digits === "" ? null : Number(digits));
        }}
        className={cn(
          "num min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed",
          fit && "field-sizing-content",
        )}
      />
      <span aria-hidden="true" className="shrink-0 text-muted-foreground">
        {CURRENCY_SYMBOL}
      </span>
    </div>
  );
}
