import { useMemo, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  ChevronRight,
  Search,
  Warehouse as WhIcon,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { products, warehouses, whName, receipts, issues } from "@/data/mock";
import { useAuth, userInitials } from "./AuthProvider";
import { AppRoute, getErrorMessage } from "@/lib/admin-api";
import { pageTitle } from "./nav";
import { useWorkspace } from "./workspace";
import { alertStock } from "./counts";

export function AppHeader() {
  const auth = useAuth();
  const currentUser = {
    name: auth.user!.name,
    initials: userInitials(auth.user!.name),
    role: auth.user!.email,
  };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { warehouse, setWarehouse } = useWorkspace();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return products
      .filter((p) => `${p.sku} ${p.name} ${p.barcode}`.toLowerCase().includes(s))
      .slice(0, 6);
  }, [q]);

  const notifications = [
    ...alertStock
      .filter((s) => s.status === "Hết hàng")
      .map((s) => ({
        id: s.id,
        icon: AlertTriangle,
        tone: "text-destructive",
        text: `${s.name} đã hết hàng tại ${whName(s.warehouse)}`,
        to: AppRoute.Inventory,
      })),
    ...receipts
      .filter((r) => r.status === "Chờ duyệt")
      .slice(0, 2)
      .map((r) => ({
        id: r.code,
        icon: Clock,
        tone: "text-warning",
        text: `Phiếu nhập ${r.code} chờ bạn duyệt`,
        to: AppRoute.Receipts,
      })),
    ...issues
      .filter((r) => r.status === "Chờ duyệt")
      .slice(0, 1)
      .map((r) => ({
        id: r.code,
        icon: Clock,
        tone: "text-warning",
        text: `Phiếu xuất ${r.code} chờ bạn duyệt`,
        to: AppRoute.Issues,
      })),
  ];
  const unread = notifications.filter((n) => !readIds.includes(n.id)).length;

  const goTo = (sku: string) => {
    setOpen(false);
    setQ("");
    navigate({ to: AppRoute.Inventory, search: { q: sku } });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-border bg-card px-6">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        <Link to={AppRoute.Overview} className="text-muted-foreground transition-colors hover:text-foreground">
          Kho hàng
        </Link>
        <ChevronRight className="size-3.5 text-muted-foreground/60" />
        <span className="truncate font-semibold text-foreground">{pageTitle(path)}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <button
              className="relative grid size-10 place-items-center rounded-full border border-border/60 bg-muted/20 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Thông báo, ${unread} chưa đọc`}
            >
              <Bell className="size-[18px]" />
              {unread > 0 && (
                <span className="num absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
                  {unread}
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96 p-0">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <p className="text-sm font-semibold">Thông báo</p>
              <button
                className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                disabled={unread === 0}
                onClick={() => setReadIds(notifications.map((n) => n.id))}
              >
                Đánh dấu đã đọc
              </button>
            </div>
            <ul className="max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.to}
                    onClick={() => setReadIds((r) => [...r, n.id])}
                    className="flex gap-3 border-b border-border px-4 py-3 text-sm last:border-0 hover:bg-muted"
                  >
                    <n.icon className={`mt-0.5 size-4 shrink-0 ${n.tone}`} />
                    <span
                      className={
                        readIds.includes(n.id) ? "text-muted-foreground" : "text-foreground"
                      }
                    >
                      {n.text}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <div className="grid size-9 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {currentUser.initials}
            </div>
            <span className="text-left leading-tight">
              <span className="block text-sm font-medium">{currentUser.name}</span>
              <span className="block text-xs text-muted-foreground">{currentUser.role}</span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="font-medium">{currentUser.name}</p>
              <p className="text-xs text-muted-foreground">{currentUser.role}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => toast("Mở trang thông tin cá nhân (mẫu)")}>
              Thông tin cá nhân
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => toast("Mở trang đổi mật khẩu (mẫu)")}>
              Đổi mật khẩu
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                void auth.logout().catch((error) => toast.error(getErrorMessage(error)));
              }}
            >
              Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
