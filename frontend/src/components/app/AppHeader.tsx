import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  ChevronRight,
  Inbox,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Warehouse as WhIcon,
  AlertTriangle,
  Cpu,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
import { products } from "@/data/mock";
import { useAuth } from "./AuthProvider";
import { UserAvatar } from "./UserAvatar";
import { ConfirmDialog } from "@/components/common";
import { api, AppRoute, ApiRoute, getErrorMessage, HttpMethod, Permission } from "@/lib/admin-api";
import { useDashboardNotifications } from "@/hooks/dashboard.hooks";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { TOUR_ATTRIBUTE, TourTarget } from "@/constants/onboarding.constants";
import { useOnboarding } from "@/features/onboarding/OnboardingProvider";
import { ChangePasswordDialog } from "@/features/profile/ChangePasswordDialog";
import { ProfileDialog } from "@/features/profile/ProfileDialog";
import { useDeviceManager } from "@/features/devices";
import { pageTitle } from "./nav";
import { useWorkspace } from "./workspace";
import { WorkspaceSelector } from "./WorkspaceSelector";

export function AppHeader() {
  const auth = useAuth();
  const { currentWarehouse } = useWorkspace();
  const queryClient = useQueryClient();
  const onboarding = useOnboarding();
  const currentUser = {
    name: auth.user!.name,
    role: auth.user!.email,
  };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { openDeviceManager, connectedCount, totalDevices } = useDeviceManager();
  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const canResetSoftware = auth.can(Permission.UsersWrite, Permission.GroupsWrite);

  const handleResetSoftware = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await api<{ reset: boolean; clearedTables: number }>(ApiRoute.AdminReset, HttpMethod.Post);
      setResetOpen(false);
      await queryClient.invalidateQueries();
      toast.success("Đã reset dữ liệu phần mềm thành công.");
      await navigate({ to: AppRoute.Overview });
    } catch (error) {
      toast.error(`Không thể reset phần mềm. ${getErrorMessage(error)}`);
    } finally {
      setResetting(false);
    }
  };

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return products
      .filter((p) => `${p.sku} ${p.name} ${p.barcode}`.toLowerCase().includes(s))
      .slice(0, 6);
  }, [q]);

  const alerts = useDashboardNotifications(auth.can(Permission.InventoryRead));
  // Hiện chỉ có cảnh báo hết hàng
  const notifications = (alerts.data ?? []).map((n) => ({
    id: n.id,
    icon: AlertTriangle,
    title: n.title,
    description: n.description,
    to: AppRoute.InventoryMovements,
  }));
  const unread = notifications.filter((n) => !readIds.includes(n.id)).length;

  const goTo = (sku: string) => {
    setOpen(false);
    setQ("");
    navigate({ to: AppRoute.Inventory, search: { q: sku } });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-border/80 bg-card/85 backdrop-blur-md px-6 shadow-2xs">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        <Link
          to={AppRoute.Overview}
          className="max-w-[260px] truncate text-muted-foreground transition-colors hover:text-foreground"
        >
          {currentWarehouse?.name ?? "Kho hàng"}
        </Link>
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
        <span className="truncate font-semibold text-foreground">{pageTitle(path)}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <WorkspaceSelector />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => openDeviceManager()}
              className="relative grid size-10 place-items-center rounded-full border border-border/60 bg-muted/20 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Quản lý thiết bị ngoại vi, ${connectedCount}/${totalDevices} thiết bị đang hoạt động`}
            >
              <Cpu className="size-[18px]" />
              {connectedCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex size-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex size-3 rounded-full bg-emerald-500 border-2 border-background" />
                </span>
              ) : (
                <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-slate-300 dark:bg-slate-600 border-2 border-background" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-center">
            <p className="font-semibold text-xs">Quản lý thiết bị ngoại vi</p>
            <p className="text-[11px] text-muted-foreground">
              {connectedCount > 0
                ? `${connectedCount}/${totalDevices} thiết bị sẵn sàng`
                : "Chưa kết nối thiết bị nào"}
            </p>
          </TooltipContent>
        </Tooltip>

        <Popover>
          <PopoverTrigger asChild>
            <button
              {...{ [TOUR_ATTRIBUTE]: TourTarget.Notifications }}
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
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold">
                Thông báo
                {unread > 0 && (
                  <span className="num rounded-full bg-destructive px-1.5 text-[11px] font-semibold leading-5 text-destructive-foreground">
                    {unread}
                  </span>
                )}
              </p>
              {notifications.length > 0 && (
                <button
                  className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                  disabled={unread === 0}
                  onClick={() => setReadIds(notifications.map((n) => n.id))}
                >
                  Đánh dấu đã đọc
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted">
                  <Inbox className="size-6 text-muted-foreground" />
                </div>
                <p className="mt-3 text-sm font-medium">Không có thông báo</p>
              </div>
            ) : (
              <ul className="max-h-[70vh] overflow-y-auto">
                {notifications.map((n) => {
                  const read = readIds.includes(n.id);
                  return (
                    <li key={n.id}>
                      <Link
                        to={n.to}
                        onClick={() => setReadIds((r) => [...r, n.id])}
                        className="flex items-start gap-3 border-b border-border px-4 py-3 last:border-0 hover:bg-muted"
                      >
                        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger-soft text-destructive">
                          <n.icon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-sm font-medium ${read ? "text-muted-foreground" : "text-foreground"}`}
                          >
                            {n.title}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{n.description}</p>
                        </div>
                        {!read && (
                          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-destructive" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </PopoverContent>
        </Popover>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-border/60 bg-muted/20 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            >
              {isFullscreen ? (
                <Minimize2 className="size-[18px]" />
              ) : (
                <Maximize2 className="size-[18px]" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p className="text-xs font-semibold">
              {isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            </p>
          </TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger
            {...{ [TOUR_ATTRIBUTE]: TourTarget.UserMenu }}
            className="flex cursor-pointer items-center gap-2.5 rounded-full py-1 pl-1 pr-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserAvatar className="size-9" />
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
            {/* Đợi menu đóng xong rồi mới mở hộp thoại để tiêu điểm không bị trả về nút mở menu. */}
            <DropdownMenuItem onClick={() => window.setTimeout(() => setProfileOpen(true), 200)}>
              Thông tin cá nhân
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => window.setTimeout(() => setPasswordOpen(true), 200)}>
              Đổi mật khẩu
            </DropdownMenuItem>
            {/* Đợi menu đóng xong (Radix trả tiêu điểm về nút mở) rồi mới bật hướng dẫn. */}
            <DropdownMenuItem onClick={() => window.setTimeout(onboarding.start, 200)}>
              Hướng dẫn sử dụng
            </DropdownMenuItem>
            {canResetSoftware && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => window.setTimeout(() => setResetOpen(true), 200)}
                >
                  <RotateCcw className="mr-2 size-4" />
                  Reset phần mềm
                </DropdownMenuItem>
              </>
            )}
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
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
      <ConfirmDialog
        open={resetOpen}
        onOpenChange={(v) => {
          if (!resetting) setResetOpen(v);
        }}
        destructive
        confirmLabel={resetting ? "Đang reset…" : "Xác nhận Reset"}
        title="Reset toàn bộ dữ liệu phần mềm?"
        description="Toàn bộ dữ liệu nghiệp vụ (sản phẩm, SKU, RFID, mẫu tem, phiếu nhập, tồn kho, đơn hàng, kiểm kê, thiết bị…) sẽ bị xóa vĩnh viễn và không thể hoàn tác. Hệ thống chỉ giữ lại: Người dùng, Nhóm người dùng, Ca làm việc, Kho/Cửa hàng, Loại hàng hóa, Nhóm hàng hóa, Đơn vị tính và Giám sát camera an ninh."
        onConfirm={() => {
          void handleResetSoftware();
        }}
      />
    </header>
  );
}
