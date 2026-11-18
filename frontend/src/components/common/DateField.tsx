import { useState } from "react";
import { format, isValid, parseISO } from "date-fns";
import { vi } from "date-fns/locale";
import { CalendarDays, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Giá trị ngày luôn là chuỗi ISO `yyyy-MM-dd` (tránh lệch múi giờ), hiển thị `dd/MM/yyyy`. */
export const toISODate = (d: Date) => format(d, "yyyy-MM-dd");
export const fromISODate = (s?: string | null): Date | undefined => {
  if (!s) return undefined;
  const d = parseISO(s);
  return isValid(d) ? d : undefined;
};
export const displayDate = (s?: string | null) => {
  const d = fromISODate(s);
  return d ? format(d, "dd/MM/yyyy") : "";
};

export function DateField({ value, onChange, placeholder = "dd/mm/yyyy", min, max, disabled, invalid, clearable = true, id, className }: {
  value?: string | null | undefined;
  onChange: (v: string | null) => void;
  placeholder?: string | undefined;
  /** ISO yyyy-MM-dd */
  min?: string | undefined;
  max?: string | undefined;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  clearable?: boolean | undefined;
  id?: string | undefined;
  className?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const selected = fromISODate(value);
  const minD = fromISODate(min);
  const maxD = fromISODate(max);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn("relative", className)}>
        <PopoverTrigger asChild>
          <button
            type="button" id={id} disabled={disabled} aria-invalid={invalid || undefined}
            className={cn(
              "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 py-2 text-left text-sm shadow-sm transition-colors cursor-pointer",
              "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
              selected && "border-primary/40",
              invalid && "border-destructive focus-visible:ring-destructive",
            )}
          >
            <span className={cn("num truncate", clearable && selected && "pr-6", !selected && "text-muted-foreground")}>{selected ? format(selected, "dd/MM/yyyy") : placeholder}</span>
            <CalendarDays className="size-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        {clearable && selected && !disabled && (
          <button type="button" aria-label="Xóa ngày" onClick={(e) => { e.stopPropagation(); onChange(null); }} className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-slate-100">
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single" locale={vi} selected={selected} {...(selected ? { defaultMonth: selected } : {})}
          captionLayout="dropdown" startMonth={minD ?? new Date(1950, 0)} endMonth={maxD ?? new Date(2100, 11)}
          disabled={[...(minD ? [{ before: minD }] : []), ...(maxD ? [{ after: maxD }] : [])]}
          onSelect={(d) => { onChange(d ? toISODate(d) : null); setOpen(false); }}
        />
      </PopoverContent>
    </Popover>
  );
}
