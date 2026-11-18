import { Fragment, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import logo from "@/assets/sasco-logo.png";
import logoIcon from "@/assets/sasco-icon.png";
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
    <div className="mx-3 my-2 border-t border-white/15" />
  ) : (
    <p className="px-3 pb-1 pt-4 text-[10.5px] font-bold uppercase tracking-wider text-sky-200/75">{NAV_SECTION_LABEL[section]}</p>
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
        preload="intent"
        aria-label={item.label}
        search={
          isAuditItem && auditActive && typeof session === "string"
            ? { auditId: session }
            : {}
        }
        className={cn(
          "group flex items-center gap-3 rounded-2xl border px-3 text-[13.5px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300",
          nested ? "h-9 text-xs" : "h-10",
          active
            ? "border-white/30 bg-white/20 text-white shadow-xs backdrop-blur-xs"
            : "border-transparent text-white/85 hover:bg-white/10 hover:text-white",
          collapsed && "justify-center px-0",
        )}
      >
        <item.icon className={cn("size-[18px] shrink-0", active ? "text-white drop-shadow-xs" : "text-sky-200 group-hover:text-white transition-colors")} />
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
        "fixed inset-y-0 left-0 z-30 flex flex-col bg-gradient-to-b from-[#1C4E9E] via-[#143E82] to-[#0D306C] text-white border-r border-blue-400/20 shadow-xl transition-[width] duration-200",
        collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
      )}
    >
      <div
        className={cn(
          "relative flex h-16 shrink-0 items-center justify-center border-b border-white/15",
          collapsed ? "px-2" : "px-4",
        )}
      >
        <Link
          to={AppRoute.Overview}
          aria-label="Về trang Tổng quan"
          className="relative inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 transition-opacity hover:opacity-90 active:scale-95"
        >
          {collapsed ? (
            <div className="flex size-10 items-center justify-center p-1">
              <img src={logoIcon} alt="SASCO" className="size-8 object-contain brightness-0 invert drop-shadow-xs" />
            </div>
          ) : (
            <div className="relative flex items-center justify-center px-2 py-1">
              <img src={logo} alt="SASCO" className="h-8 w-auto object-contain brightness-0 invert drop-shadow-xs" />
              {/* Dải lụa vàng cong nhẹ dưới chữ SASCO theo đúng nhận diện thương hiệu */}
              <svg className="pointer-events-none absolute -bottom-1 right-1 h-3 w-12" viewBox="0 0 48 12" fill="none">
                <path d="M2 10 Q 24 10 46 2" stroke="url(#goldCurve)" strokeWidth="2.2" strokeLinecap="round" />
                <defs>
                  <linearGradient id="goldCurve" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#E5B869" stopOpacity="0.2" />
                    <stop offset="50%" stopColor="#F5D07A" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#DFAD51" stopOpacity="1" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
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
                      "group flex h-10 w-full items-center gap-3 rounded-2xl border border-transparent px-3 text-[13.5px] font-semibold text-white/85 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300",
                      hasActive && !open && "text-white font-semibold bg-white/10 border-white/15",
                    )}
                  >
                    <group.icon className="size-[18px] shrink-0 text-sky-200 group-hover:text-white transition-colors" />
                    <span className="flex-1 truncate text-left">{group.label}</span>
                    <ChevronDown className={cn("size-4 shrink-0 transition-transform text-sky-200 group-hover:text-white", open && "rotate-180")} />
                  </button>
                  {open && (
                    <ul className="mt-0.5 space-y-0.5 border-l border-white/20 pl-2.5 ml-4.5">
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
      <div className="border-t border-white/15 p-2.5">
        {!collapsed ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/10 p-2.5 backdrop-blur-md">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-[#0066CC] to-[#00A3FF] text-xs font-bold text-white shadow-xs">
              {currentUser.name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">{currentUser.name}</p>
              <p className="truncate text-[11px] text-sky-100/75">{currentUser.role}</p>
            </div>
            <button
              type="button"
              onClick={onToggle}
              {...{ [TOUR_ATTRIBUTE]: TourTarget.SidebarToggle }}
              aria-label="Thu gọn thanh điều hướng"
              className="rounded-lg p-1 text-sky-200 hover:bg-white/15 hover:text-white transition-colors"
            >
              <ChevronsLeft className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <span title={`${currentUser.name} (${currentUser.role})`} className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-[#0066CC] to-[#00A3FF] text-xs font-bold text-white shadow-xs">
              {currentUser.name.charAt(0).toUpperCase()}
            </span>
            <button
              type="button"
              onClick={onToggle}
              {...{ [TOUR_ATTRIBUTE]: TourTarget.SidebarToggle }}
              aria-label="Mở rộng thanh điều hướng"
              className="rounded-md p-1.5 text-sky-200 hover:bg-white/15 hover:text-white transition-colors"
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
