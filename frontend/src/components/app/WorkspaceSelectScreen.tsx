import { useMemo, useState } from "react";
import {
  ChevronRight,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  RotateCw,
  Search,
  Store,
  Warehouse,
} from "lucide-react";
import cardStoreBg from "@/assets/card-store-bg.png";
import cardWarehouseBg from "@/assets/card-warehouse-bg.jpg";
import logo from "@/assets/sasco-logo.png";
import workspaceBg from "@/assets/workspace-bg.svg";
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
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#EAF2FF]">
      <img
        src={workspaceBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover select-none"
      />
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
              className="gap-1.5 rounded-full bg-white"
            >
              <LogOut className="size-3.5" />
              <span>Đăng xuất</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-6 pb-12 pt-8 sm:pt-10">
        <div className="flex w-full max-w-[820px] flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5 text-left">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#3D7DF2] to-[#1347AC] text-white shadow-md shadow-blue-600/20">
              <Warehouse className="size-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#0F254A] sm:text-2xl">
                Chọn cửa hàng / kho làm việc
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Chọn một cửa hàng hoặc kho mà tài khoản được phép truy cập để bắt đầu làm việc:
              </p>
            </div>
          </div>

          {warehouses.length > 4 && (
            <div className="relative w-full sm:w-64">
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
          <div className="flex flex-col items-center justify-center py-16 text-sm text-slate-500">
            <LoaderCircle className="mb-3 size-7 animate-spin text-primary" />
            Đang tải danh sách cửa hàng / kho được phân quyền…
          </div>
        ) : error ? (
          <div className="mx-auto mt-8 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-base font-semibold text-slate-900">
              Không thể tải danh sách cửa hàng / kho
            </p>
            <p className="mt-1.5 text-sm text-slate-500">Vui lòng kiểm tra kết nối và thử lại.</p>
            <Button type="button" onClick={retry} className="mt-5 gap-2">
              <RotateCw className="size-4" />
              Thử lại
            </Button>
          </div>
        ) : warehouses.length === 0 ? (
          <div className="mx-auto mt-8 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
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
          <div className="mt-8 w-full max-w-md rounded-2xl border border-dashed border-slate-200 bg-white/80 p-10 text-center text-sm text-slate-500">
            Không tìm thấy cửa hàng / kho phù hợp với từ khóa "{query}".
          </div>
        ) : (
          <div className="mt-7 flex w-full flex-wrap justify-center gap-6">
            {filtered.map((w) => {
              const isStore = w.type === WarehouseType.Store;
              const isPreferred = w.id === user?.preferredWarehouseId;
              const subtitle =
                [w.airport, w.terminal].filter(Boolean).join(" - ") ||
                w.description ||
                "Điểm vận hành được phân quyền";

              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={saving}
                  onClick={() => enterWorkspace(w.id)}
                  className="group relative flex w-full flex-col overflow-hidden rounded-[22px] border border-white/95 bg-white p-5 text-left shadow-[0_14px_34px_-14px_rgba(20,58,128,0.18)] ring-1 ring-blue-100/80 transition-all duration-150 hover:-translate-y-0.5 hover:ring-primary/40 hover:shadow-[0_18px_40px_-14px_rgba(20,58,128,0.26)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:w-[376px]"
                >
                  <img
                    src={isStore ? cardStoreBg : cardWarehouseBg}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-44 w-full object-cover object-right-top select-none"
                    style={{
                      maskImage: "linear-gradient(to bottom, black 70%, transparent 100%)",
                      WebkitMaskImage: "linear-gradient(to bottom, black 70%, transparent 100%)",
                    }}
                  />

                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#3D7DF2] to-[#1347AC] text-white shadow-md shadow-blue-600/25 transition-transform duration-150 group-hover:scale-105">
                      {isStore ? (
                        <Store className="size-5.5" />
                      ) : (
                        <Warehouse className="size-5.5" />
                      )}
                    </div>
                    {isPreferred && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-white/95 px-3 py-1 text-[11.5px] font-semibold text-[#1853C2] shadow-2xs">
                        <MapPin className="size-3 fill-[#1853C2] text-white" />
                        Gần nhất
                      </span>
                    )}
                  </div>

                  <div className="relative z-10 mt-4 border-l-[3px] border-[#1A56DB] pl-3">
                    <h2 className="line-clamp-1 text-[17px] font-bold leading-snug text-[#0F254A]">
                      {w.name}
                    </h2>
                    <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[#3B5984]">
                      {subtitle}
                    </p>
                  </div>

                  <div className="relative z-10 mt-4 flex-1 space-y-2 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-[#2E62C6]" />
                      <span className="line-clamp-2">{w.address || "Chưa cập nhật địa chỉ"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="size-3.5 shrink-0 text-[#2E62C6]" />
                      <span className="truncate">{w.phone || "Chưa cập nhật SĐT"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="size-3.5 shrink-0 text-[#2E62C6]" />
                      <span className="truncate">{w.email || "Chưa cập nhật email"}</span>
                    </div>
                  </div>

                  <div className="relative z-10 mt-5 flex items-center justify-between gap-2 rounded-xl border border-blue-100/80 bg-[#EEF4FD] px-3.5 py-2.5 text-xs text-slate-700 transition-colors group-hover:border-blue-200 group-hover:bg-[#E4EEFD]">
                    <span className="flex min-w-0 items-center gap-2 truncate">
                      {isStore ? (
                        <Store className="size-3.5 shrink-0 text-[#1853C2]" />
                      ) : (
                        <Package className="size-3.5 shrink-0 text-[#1853C2]" />
                      )}
                      <span className="truncate">
                        <strong className="font-semibold text-[#0F254A]">
                          {isStore ? "Cửa hàng:" : "Kho:"}
                        </strong>{" "}
                        {w.code}
                        {w.operatingHours ? ` · ${w.operatingHours}` : ""}
                      </span>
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
