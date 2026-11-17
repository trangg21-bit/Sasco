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
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: KpiTone;
  change?: number;
  to?: string;
}) {
  const body = (
    <>
      <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl", toneClass[tone])}>
        <Icon className="size-5.5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium text-slate-600">{label}</p>
        <p className="num my-0.5 truncate text-[26px] font-bold leading-none tracking-tight text-slate-900">
          {value}
        </p>
        {(hint || change !== undefined) && (
          <p className="mt-1 flex items-center gap-1.5 truncate text-[12.5px] text-slate-500">
            {change !== undefined && (
              <span
                className={cn(
                  "num inline-flex items-center gap-0.5 font-semibold",
                  change >= 0 ? "text-success" : "text-destructive",
                )}
              >
                {change >= 0 ? (
                  <TrendingUp className="size-3.5" />
                ) : (
                  <TrendingDown className="size-3.5" />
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
  const cls = "flex items-center gap-3.5 rounded-2xl border border-border/80 bg-card p-4 sm:p-4.5 shadow-2xs hover:shadow-xs transition-shadow";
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

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-2 gap-3.5 xl:grid-cols-4">{children}</div>;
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
