import { useMemo, useState } from "react";
import {
  ChevronRight,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RotateCw,
  Search,
  Store,
  Warehouse,
} from "lucide-react";
import logo from "@/assets/sasco-logo.png";
import appBg from "@/assets/app-bg.svg?no-inline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WarehouseType } from "@/lib/admin-api";
import { useAuth } from "./AuthProvider";
import { UserAvatar } from "./UserAvatar";
import { useWorkspace } from "./workspace";

export function WorkspaceSelectScreen() {
  const { user, logout } = useAuth();
  const { warehouses, enterWorkspace, loading, saving, error, retry } = useWorkspace();
  const [query, setQuery] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return warehouses;
    return warehouses.filter((w) =>
      `${w.name} ${w.code} ${w.airport ?? ""} ${w.terminal ?? ""} ${w.address ?? ""}`
        .toLowerCase()
        .includes(keyword),
    );
  }, [warehouses, query]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      className="flex min-h-screen w-full flex-col bg-slate-50/80 bg-cover bg-[right_top] bg-fixed bg-no-repeat"
      style={{ backgroundImage: `url("${appBg}")` }}
    >
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-3">
            <img src={logo} alt="SASCO" className="h-8 w-auto object-contain" />
            <div className="hidden sm:block border-l border-slate-200 pl-3">
              <p className="text-sm font-semibold text-slate-900">SASCO</p>
              <p className="text-[11px] text-slate-500">Hệ thống quản lý kho & bán hàng</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="flex items-center gap-2.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 shadow-2xs">
                <UserAvatar className="size-7" />
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-slate-900">{user.name}</p>
                  <p className="text-[11px] text-slate-500">{user.email}</p>
                </div>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={loggingOut}
              className="gap-1.5"
            >
              <LogOut className="size-3.5" />
              <span>Đăng xuất</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Chọn cửa hàng / kho làm việc
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Chọn một cửa hàng hoặc kho mà tài khoản được phép truy cập để bắt đầu làm việc:
            </p>
          </div>

          {warehouses.length > 4 && (
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo tên, mã, sân bay…"
                className="bg-white pl-9"
              />
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center py-20 text-sm text-slate-500">
            <LoaderCircle className="mb-3 size-7 animate-spin text-primary" />
            Đang tải danh sách cửa hàng / kho được phân quyền…
          </div>
        ) : error ? (
          <div className="mx-auto mt-16 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-base font-semibold text-slate-900">
              Không thể tải danh sách cửa hàng / kho
            </p>
            <p className="mt-1.5 text-sm text-slate-500">
              Vui lòng kiểm tra kết nối và thử lại.
            </p>
            <Button type="button" onClick={retry} className="mt-5 gap-2">
              <RotateCw className="size-4" />
              Thử lại
            </Button>
          </div>
        ) : warehouses.length === 0 ? (
          <div className="mx-auto mt-16 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
              <LayoutGrid className="size-6" />
            </div>
            <p className="text-base font-semibold text-slate-900">
              Tài khoản chưa được phân quyền cửa hàng / kho
            </p>
            <p className="mt-1.5 text-sm text-slate-500">
              Vui lòng liên hệ quản trị viên để được gán quyền truy cập kho hoặc cửa hàng.
            </p>
            <Button type="button" variant="outline" onClick={handleLogout} className="mt-5 gap-2">
              <LogOut className="size-4" />
              Đăng xuất
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-200 bg-white/70 p-10 text-center text-sm text-slate-500">
            Không tìm thấy cửa hàng / kho phù hợp với từ khóa "{query}".
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((w) => {
              const isStore = w.type === WarehouseType.Store;
              const isPreferred = w.id === user?.preferredWarehouseId;
              const subtitle =
                [w.airport, w.terminal].filter(Boolean).join(" · ") ||
                w.description ||
                "Điểm vận hành được phân quyền";

              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={saving}
                  onClick={() => enterWorkspace(w.id)}
                  className="group relative flex flex-col rounded-2xl border border-slate-200/85 bg-white p-6 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      {isStore ? <Store className="size-5" /> : <Warehouse className="size-5" />}
                    </div>
                    {isPreferred && (
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                        Gần nhất
                      </span>
                    )}
                  </div>

                  <h2 className="mt-4 text-base font-bold text-slate-900 line-clamp-1">
                    {w.name}
                  </h2>

                  <p className="mt-1 text-xs font-medium text-slate-500 line-clamp-1">
                    {subtitle}
                  </p>

                  <div className="mt-3.5 flex-1 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                      <span className="line-clamp-2">
                        {w.address || "Chưa cập nhật địa chỉ"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="size-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {w.phone || "Chưa cập nhật SĐT"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="size-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {w.email || "Chưa cập nhật email"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                    <span className="truncate">
                      {isStore ? "Cửa hàng" : "Kho"} · {w.code}
                      {w.operatingHours ? ` · ${w.operatingHours}` : ""}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

