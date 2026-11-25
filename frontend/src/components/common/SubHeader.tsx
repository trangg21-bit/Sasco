import { Fragment, type ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type BreadcrumbItem = {
  text: string;
  /** Có `to` thì là liên kết điều hướng, không có thì là mục hiện tại */
  to?: LinkProps["to"] | undefined;
};

export type SubHeaderAction = {
  label: string;
  icon?: ReactNode;
  variant?: ButtonProps["variant"];
  onClick?: () => void;
  to?: LinkProps["to"];
  hide?: () => boolean;
  disabled?: () => boolean;
};

/**
 * Tiêu đề trang: breadcrumb + tiêu đề + mô tả + nhóm nút hành động.
 * Tùy chọn `icon` hoặc `illustration` khi trang cần minh họa cụ thể.
 */
export function SubHeader({ title, description, breadcrumbs, actions, icon, children }: {
  title: string;
  description?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: SubHeaderAction[];
  icon?: ReactNode;
  children?: ReactNode;
}) {
  const visible = (actions ?? []).filter((a) => !a.hide?.());
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        {icon && (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#0066CC] to-[#00A3FF] text-white shadow-md shadow-blue-500/25">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          {breadcrumbs && breadcrumbs.length > 0 && (
            <nav aria-label="Breadcrumb" className="mb-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              {breadcrumbs.map((b, i) => (
                <Fragment key={`${b.text}-${i}`}>
                  {i > 0 && <ChevronRight className="size-3 text-slate-400" aria-hidden />}
                  {b.to ? (
                    <Link to={b.to} className="hover:text-primary transition-colors">{b.text}</Link>
                  ) : (
                    <span aria-current={i === breadcrumbs.length - 1 ? "page" : undefined} className="font-medium text-slate-700">{b.text}</span>
                  )}
                </Fragment>
              ))}
            </nav>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-0.5 text-xs sm:text-sm text-slate-500">{description}</p>}
        </div>
      </div>

      {(visible.length > 0 || children) && (
        <div className="flex flex-wrap items-center gap-2">
          {visible.map((a) => (
            <Button
              key={a.label}
              variant={a.variant ?? "default"}
              disabled={a.disabled?.() ?? false}
              onClick={a.onClick}
              asChild={Boolean(a.to)}
              className={cn(
                "h-10 rounded-xl px-4 text-[13px] font-semibold shadow-sm transition-all active:scale-95 cursor-pointer",
                (!a.variant || a.variant === "default") && "bg-[#1657CB] hover:bg-[#1249AF] text-white shadow-blue-600/20 hover:shadow-md",
              )}
            >
              {a.to ? (
                <Link to={a.to}>
                  {a.icon}
                  {a.label}
                </Link>
              ) : (
                <>
                  {a.icon}
                  {a.label}
                </>
              )}
            </Button>
          ))}
          {children}
        </div>
      )}
    </div>
  );
}
