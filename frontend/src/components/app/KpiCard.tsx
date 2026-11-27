import type { ComponentType, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type KpiTone = "brand" | "success" | "warning" | "danger";
const toneClass: Record<KpiTone, string> = {
  brand: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-destructive",
};

/** Chuẩn thẻ chỉ số dùng ở đầu các trang. `change` là % so với kỳ trước. */
export function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "brand",
  change,
  to,
  size = "default",
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: KpiTone;
  change?: number;
  to?: string;
  size?: "default" | "sm";
}) {
  const isSm = size === "sm";
  const isTextValue = typeof value === "string" && !/^[+-]?\d[\d.,\s]*₫?$/.test(value.trim());

  const body = (
    <>
      <div
        className={cn(
          "grid shrink-0 place-items-center rounded-xl",
          isSm ? "size-9" : "size-11",
          toneClass[tone],
        )}
      >
        <Icon className={isSm ? "size-4.5" : "size-5.5"} />
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate font-medium text-slate-500", isSm ? "text-xs" : "text-[13.5px]")}>
          {label}
        </p>
        <p
          className={cn(
            "num my-0.5 truncate leading-tight tracking-tight text-slate-900",
            isSm
              ? isTextValue
                ? "text-[14px] font-semibold"
                : "text-[18px] font-bold"
              : isTextValue
                ? "text-[18px] font-semibold"
                : "text-[26px] font-bold",
          )}
        >
          {value}
        </p>
        {(hint || change !== undefined) && (
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-slate-500">
            {change !== undefined && (
              <span
                className={cn(
                  "num inline-flex items-center gap-0.5 font-semibold",
                  change >= 0 ? "text-success" : "text-destructive",
                )}
              >
                {change >= 0 ? (
                  <TrendingUp className="size-3" />
                ) : (
                  <TrendingDown className="size-3" />
                )}
                {change >= 0 ? "+" : ""}
                {change.toString().replace(".", ",")}%
              </span>
            )}
            {hint}
          </p>
        )}
      </div>
    </>
  );
  const cls = cn(
    "flex items-center rounded-2xl border border-border/80 bg-card shadow-2xs hover:shadow-xs transition-shadow",
    isSm ? "gap-2.5 p-3" : "gap-3.5 p-4 sm:p-4.5",
  );
  return to ? (
    <Link
      to={to}
      className={cn(
        cls,
        "transition-shadow hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function KpiRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mb-4 grid grid-cols-2 gap-3.5 xl:grid-cols-4", className)}>{children}</div>;
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div
      className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-primary"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
