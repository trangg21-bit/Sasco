import { Fragment, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import logo from "@/assets/sasco-logo.png";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";
import { UserAvatar } from "./UserAvatar";
import { inventoryAuditNav, navItems } from "./nav";
import { NAV_GROUPS, NAV_SECTION_LABEL, NavGroupKey, type NavSection } from "./nav-groups";
import { AppRoute } from "@/lib/admin-api";
import { AuditSearchKey } from "@/constants/inventory-audit.constants";
import { SECTION_TOUR_TARGET, TOUR_ATTRIBUTE, TourTarget } from "@/constants/onboarding.constants";

/** Thuộc tính đánh dấu để hướng dẫn làm nổi bật cả nhóm menu (xem `OnboardingTour`). */
const tourAttr = (section: NavSection | undefined) => ({
  [TOUR_ATTRIBUTE]: section ? SECTION_TOUR_TARGET[section] : TourTarget.Overview,
});

/** Chiều rộng menu: mở rộng 251px (gọn hơn 16rem một chút), thu gọn 4rem. Khung giữ chỗ và menu cố định dùng chung hai giá trị này. */
const EXPANDED_WIDTH = "w-62.75";
const COLLAPSED_WIDTH = "w-16";

type NavItem = (typeof navItems)[number];
type NavEntry = ({ kind: "item"; item: NavItem } | { kind: "group"; key: NavGroupKey; children: NavItem[] }) & { section?: NavSection | undefined };
const sectionOf = (item: NavItem): NavSection | undefined => ("section" in item ? item.section : undefined);

/** Tiêu đề nhóm nghiệp vụ (menu thu gọn: chỉ một đường kẻ). */
function SectionHeading({ section, collapsed }: { section: NavSection; collapsed: boolean }) {
  return collapsed ? (
    <div className="mx-3 my-2 border-t border-border" />
  ) : (
    <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{NAV_SECTION_LABEL[section]}</p>
  );
}

export function AppSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const session = useRouterState({ select: (s) => s.location.search[AuditSearchKey.Session] });
  const auditActive =
    path === AppRoute.InventoryAudit || path.startsWith(`${AppRoute.InventoryAudit}/`);
  const auth = useAuth();
  const currentUser = {
    name: auth.user!.name,
    role: auth.user!.email,
  };
  const [openGroups, setOpenGroups] = useState<Partial<Record<NavGroupKey, boolean>>>({});
  const visible = navItems.filter((item) => !("permissions" in item) || auth.can(...item.permissions));
  /** Gom các mục có cùng `parent` thành một mục cha (đặt tại vị trí của mục con đầu tiên). */
  const entries: NavEntry[] = [];
  for (const item of visible) {
    if (!("parent" in item)) { entries.push({ kind: "item", item, section: sectionOf(item) }); continue; }
    const group = entries.find((e): e is Extract<NavEntry, { kind: "group" }> => e.kind === "group" && e.key === item.parent);
    if (group) group.children.push(item);
    else entries.push({ kind: "group", key: item.parent, children: [item], section: sectionOf(item) });
  }

  const renderLink = (item: NavItem, nested: boolean) => {
    const active = path === item.to;
    const isAuditItem = inventoryAuditNav.some((screen) => screen.to === item.to);
    const link = (
      <Link
        to={item.to}
        aria-label={item.label}
        search={
          isAuditItem && auditActive && typeof session === "string"
            ? { auditId: session }
            : {}
        }
        className={cn(
          "group flex items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
          nested ? "h-9" : "h-10",
          active
            ? "bg-primary text-primary-foreground font-semibold shadow-xs hover:bg-primary hover:text-primary-foreground"
            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
          collapsed && "justify-center px-0",
        )}
      >
        <item.icon className={cn("size-[18px] shrink-0", active ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground")} />
        {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      </Link>
    );
    return collapsed ? (
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    ) : (
      link
    );
  };

  return (
    // Giữ chỗ cho menu; menu cố định theo khung nhìn nên logo và menu không cuộn theo nội dung trang
    <div className={cn("shrink-0 transition-[width] duration-200", collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH)}>
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex flex-col bg-sidebar border-r border-border shadow-xs transition-[width] duration-200",
        collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center justify-center",
          collapsed ? "px-2" : "px-5",
        )}
      >
        <Link
          to={AppRoute.Overview}
          aria-label="Về trang Tổng quan"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          {collapsed ? (
            <div className="h-[38px] w-[38px] overflow-hidden">
              <img src={logo} alt="SASCO" className="h-[38px] max-w-none" />
            </div>
          ) : (
            <img src={logo} alt="SASCO" className="h-[45.6px] w-auto" />
          )}
        </Link>
      </div>
      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-3" aria-label="Điều hướng chính">
        <ul className="space-y-0.5">
          {entries.map((entry, index) => {
            const heading = entry.section && entry.section !== entries[index - 1]?.section ? <SectionHeading section={entry.section} collapsed={collapsed} /> : null;
            if (entry.kind === "group") {
              const group = NAV_GROUPS[entry.key];
              // Thu gọn menu: mục con hiện như các biểu tượng riêng; mở rộng: một mục cha xổ ra các mục con
              if (collapsed) return <Fragment key={entry.key}>{heading && <li {...tourAttr(entry.section)}>{heading}</li>}{entry.children.map((child) => <li key={child.to} {...tourAttr(entry.section)}>{renderLink(child, false)}</li>)}</Fragment>;
              const open = openGroups[entry.key] ?? entry.children.some((c) => path === c.to);
              const hasActive = entry.children.some((c) => path === c.to);
              return (
                <li key={entry.key} {...tourAttr(entry.section)}>
                  {heading}
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenGroups((o) => ({ ...o, [entry.key]: !open }))}
                    className={cn(
                      "group flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                      hasActive && !open && "text-foreground",
                    )}
                  >
                    <group.icon className="size-[18px] shrink-0 text-muted-foreground group-hover:text-foreground" />
                    <span className="flex-1 truncate text-left">{group.label}</span>
                    <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
                  </button>
                  {open && (
                    <ul className="mt-0.5 space-y-0.5 border-l border-border pl-2 ml-5">
                      {entry.children.map((child) => <li key={child.to}>{renderLink(child, true)}</li>)}
                    </ul>
                  )}
                </li>
              );
            }
            const item = entry.item;
            return (
              <li key={item.to} {...tourAttr(entry.section)}>
                {heading}
                {renderLink(item, false)}
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t border-sidebar-border p-2.5">
        {!collapsed ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-muted/20 p-2">
            <UserAvatar className="size-8 shadow-xs" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">{currentUser.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{currentUser.role}</p>
            </div>
            <button
              type="button"
              onClick={onToggle}
              {...{ [TOUR_ATTRIBUTE]: TourTarget.SidebarToggle }}
              aria-label="Thu gọn thanh điều hướng"
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <ChevronsLeft className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <span title={`${currentUser.name} (${currentUser.role})`}>
              <UserAvatar className="size-8 shadow-xs" />
            </span>
            <button
              type="button"
              onClick={onToggle}
              {...{ [TOUR_ATTRIBUTE]: TourTarget.SidebarToggle }}
              aria-label="Mở rộng thanh điều hướng"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronsRight className="size-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
    </div>
  );
}
