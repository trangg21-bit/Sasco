import { useMemo, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Bell, ChevronRight, Search, Warehouse as WhIcon, AlertTriangle, Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { currentUser, products, warehouses, whName, receipts, issues } from "@/data/mock";
import { pageTitle } from "./nav";
import { useWorkspace } from "./workspace";
import { alertStock } from "./counts";

export function AppHeader() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { warehouse, setWarehouse } = useWorkspace();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return products.filter((p) => `${p.sku} ${p.name} ${p.barcode}`.toLowerCase().includes(s)).slice(0, 6);
  }, [q]);

  const notifications = [
    ...alertStock.filter((s) => s.status === "Hết hàng").map((s) => ({ id: s.id, icon: AlertTriangle, tone: "text-destructive", text: `${s.name} đã hết hàng tại ${whName(s.warehouse)}`, to: "/ton-kho" as const })),
    ...receipts.filter((r) => r.status === "Chờ duyệt").slice(0, 2).map((r) => ({ id: r.code, icon: Clock, tone: "text-warning", text: `Phiếu nhập ${r.code} chờ bạn duyệt`, to: "/nhap-kho" as const })),
    ...issues.filter((r) => r.status === "Chờ duyệt").slice(0, 1).map((r) => ({ id: r.code, icon: Clock, tone: "text-warning", text: `Phiếu xuất ${r.code} chờ bạn duyệt`, to: "/xuat-kho" as const })),
  ];
  const unread = notifications.filter((n) => !readIds.includes(n.id)).length;

  const goTo = (sku: string) => {
    setOpen(false); setQ("");
    navigate({ to: "/ton-kho", search: { q: sku } });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 bg-background/90 px-6 backdrop-blur">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        <Link to="/" className="text-muted-foreground hover:text-foreground">Kho hàng</Link>
        <ChevronRight className="size-3.5 text-muted-foreground/60" />
        <span className="truncate font-medium text-foreground">{pageTitle(path)}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <Select value={warehouse} onValueChange={(v) => { setWarehouse(v); toast.success(`Đang làm việc tại: ${v === "all" ? "Tất cả kho" : warehouses.find((w) => w.code === v)?.name}`); }}>
          <SelectTrigger className="h-10 w-56 gap-2 rounded-full border-0 bg-card shadow-card" aria-label="Kho đang làm việc">
            <WhIcon className="size-4 text-primary" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả kho (5)</SelectItem>
            {warehouses.map((w) => <SelectItem key={w.code} value={w.code}>{w.name}</SelectItem>)}
          </SelectContent>
        </Select>

        <Popover open={open && q.length > 0} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <div className="relative w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                onKeyDown={(e) => { if (e.key === "Enter" && results[0]) goTo(results[0].sku); }}
                placeholder="Tìm mã hàng, tên, barcode…"
                className="h-10 w-full rounded-full border-0 bg-card pl-9 pr-14 shadow-card text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/30"
              />
              <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-border bg-card px-1.5 text-[10px] text-muted-foreground">Enter</kbd>
            </div>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1" onOpenAutoFocus={(e) => e.preventDefault()}>
            {results.length === 0 ? (
              <p className="px-3 py-4 text-center text-sm text-muted-foreground">Không có mã hàng khớp “{q}”</p>
            ) : results.map((p) => (
              <button key={p.sku} onClick={() => goTo(p.sku)} className="flex w-full flex-col rounded px-3 py-2 text-left hover:bg-muted focus:bg-muted focus:outline-none">
                <span className="text-sm font-medium">{p.name}</span>
                <span className="num text-xs text-muted-foreground">{p.sku} · {p.category}</span>
              </button>
            ))}
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <button className="relative grid size-10 place-items-center rounded-full bg-card text-muted-foreground shadow-card hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Thông báo, ${unread} chưa đọc`}>
              <Bell className="size-[18px]" />
              {unread > 0 && <span className="num absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">{unread}</span>}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96 p-0">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <p className="text-sm font-semibold">Thông báo</p>
              <button className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline" disabled={unread === 0} onClick={() => setReadIds(notifications.map((n) => n.id))}>Đánh dấu đã đọc</button>
            </div>
            <ul className="max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id}>
                  <Link to={n.to} onClick={() => setReadIds((r) => [...r, n.id])} className="flex gap-3 border-b border-border px-4 py-3 text-sm last:border-0 hover:bg-muted">
                    <n.icon className={`mt-0.5 size-4 shrink-0 ${n.tone}`} />
                    <span className={readIds.includes(n.id) ? "text-muted-foreground" : "text-foreground"}>{n.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <div className="grid size-9 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{currentUser.initials}</div>
            <span className="text-left leading-tight"><span className="block text-sm font-medium">{currentUser.name}</span><span className="block text-xs text-muted-foreground">{currentUser.role}</span></span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal"><p className="font-medium">{currentUser.name}</p><p className="text-xs text-muted-foreground">{currentUser.role}</p></DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => toast("Mở trang thông tin cá nhân (mẫu)")}>Thông tin cá nhân</DropdownMenuItem>
            <DropdownMenuItem onClick={() => toast("Mở trang đổi mật khẩu (mẫu)")}>Đổi mật khẩu</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => toast("Đã đăng xuất (mẫu)")}>Đăng xuất</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
