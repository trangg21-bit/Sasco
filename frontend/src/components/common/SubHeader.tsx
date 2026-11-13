import { Fragment, type ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

export type BreadcrumbItem = {
  text: string;
  /** Có `to` thì là liên kết điều hướng, không có thì là mục hiện tại */
  to?: LinkProps["to"] | undefined;
};

export type SubHeaderAction = {
  label: string;
  icon?: ReactNode;
  variant?: ButtonProps["variant"];
  onClick: () => void;
  hide?: () => boolean;
  disabled?: () => boolean;
};

/**
 * Tiêu đề trang: breadcrumb + tiêu đề + mô tả + nhóm nút hành động.
 * Bố cục giống PageHeader hiện có; dùng khi trang cần breadcrumb hoặc actions khai báo theo cấu hình.
 * `children` hiển thị cạnh nhóm nút (tương đương slot `div[role=actions]`).
 */
export function SubHeader({ title, description, breadcrumbs, actions, children }: {
  title: string;
  description?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: SubHeaderAction[];
  children?: ReactNode;
}) {
  const visible = (actions ?? []).filter((a) => !a.hide?.());
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 flex flex-wrap items-center gap-1.5 text-sm">
            {breadcrumbs.map((b, i) => (
              <Fragment key={`${b.text}-${i}`}>
                {i > 0 && <ChevronRight className="size-3.5 text-muted-foreground/60" aria-hidden />}
                {b.to ? (
                  <Link to={b.to} className="text-muted-foreground hover:text-foreground">{b.text}</Link>
                ) : (
                  <span aria-current={i === breadcrumbs.length - 1 ? "page" : undefined} className="font-medium text-foreground">{b.text}</span>
                )}
              </Fragment>
            ))}
          </nav>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {(visible.length > 0 || children) && (
        <div className="flex flex-wrap items-center gap-2">
          {visible.map((a) => (
            <Button key={a.label} variant={a.variant ?? "default"} disabled={a.disabled?.() ?? false} onClick={a.onClick} className="rounded-xl shadow-xs">
              {a.icon}
              {a.label}
            </Button>
          ))}
          {children}
        </div>
      )}
    </div>
  );
}
