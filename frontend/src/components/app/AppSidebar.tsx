import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import logo from "@/assets/sasco-logo.png";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useAuth, userInitials } from "./AuthProvider";
import { navItems } from "./nav";
import { pendingCount } from "./counts";
import { AppRoute } from "@/lib/admin-api";

export function AppSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const auth = useAuth();
  const currentUser = {
    name: auth.user!.name,
    initials: userInitials(auth.user!.name),
    role: auth.user!.email,
  };
  return (
    <aside
      className={cn(
        "sticky top-0 flex h-screen shrink-0 flex-col bg-sidebar shadow-card transition-[width] duration-200",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div className={cn("flex h-16 items-center", collapsed ? "justify-center px-2" : "px-5")}>
        <Link
          to={AppRoute.Overview}
          aria-label="Về trang Tổng quan"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          {collapsed ? (
            <div className="h-8 w-8 overflow-hidden">
              <img src={logo} alt="SASCO" className="h-8 max-w-none" />
            </div>
          ) : (
            <img src={logo} alt="SASCO" className="h-8 w-auto" />
          )}
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Điều hướng chính">
        <ul className="space-y-0.5">
          {navItems
            .filter((item) => !("permissions" in item) || auth.can(...item.permissions))
            .map((item) => {
              const active = path === item.to;
              const badge =
                item.to === AppRoute.Receipts
                  ? pendingCount.nhap
                  : item.to === AppRoute.Issues
                    ? pendingCount.xuat
                    : 0;
              const link = (
                <Link
                  to={item.to}
                  className={cn(
                    "group flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    active &&
                      "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    collapsed && "justify-center px-0",
                  )}
                >
                  <item.icon
                    className={cn(
                      "size-[18px] shrink-0",
                      active
                        ? "text-sidebar-accent-foreground"
                        : "text-muted-foreground group-hover:text-foreground",
                    )}
                  />
                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  {!collapsed && badge > 0 && (
                    <span className="num min-w-5 rounded-full bg-warning px-1.5 text-center text-[11px] font-semibold leading-5 text-primary-foreground">
                      {badge}
                    </span>
                  )}
                </Link>
              );
              return (
                <li key={item.to}>
                  {"group" in item &&
                    (collapsed ? (
                      <div className="mx-3 my-2 border-t border-border" />
                    ) : (
                      <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {item.group}
                      </p>
                    ))}
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{link}</TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
        </ul>
      </nav>
      <div className="border-t border-sidebar-border p-2.5">
        {!collapsed ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-border/50 bg-muted/40 p-2">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground shadow-xs">
              {currentUser.initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold leading-snug text-foreground">
                {currentUser.name}
              </p>
              <p className="truncate text-[11px] leading-tight text-muted-foreground">
                {currentUser.role} · SASCO
              </p>
            </div>
            <button
              type="button"
              onClick={onToggle}
              title="Thu gọn menu"
              aria-label="Thu gọn menu"
              className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronsLeft className="size-4" />
            </button>
          </div>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggle}
                className="mx-auto grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Mở rộng menu"
              >
                <ChevronsRight className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Mở rộng menu</TooltipContent>
          </Tooltip>
        )}
      </div>
    </aside>
  );
}
