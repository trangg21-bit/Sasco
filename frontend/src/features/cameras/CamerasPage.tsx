import { useEffect, useState } from "react";
import {
  Camera,
  DoorClosed,
  Maximize2,
  Radio,
  RotateCw,
  Server,
  Settings,
  Store,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { WorkspaceScope } from "@/constants/warehouse.constants";
import { Button } from "@/components/ui/button";
import { useMyWarehouses } from "@/hooks/rfid.hooks";
import { api, ApiRoute, CameraView, Permission } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { CameraConfigTable } from "./components/CameraConfigTable";
import { CameraGrid } from "./components/CameraGrid";
import { CameraPlayer } from "./components/CameraPlayer";
import { CameraStreamType } from "./types";

export function CamerasPage() {
  const auth = useAuth();
  const { warehouse: workspaceWarehouse } = useWorkspace();
  const canRead = auth.can(Permission.RfidRead, Permission.RfidWrite);

  const { data: warehouses = [] } = useMyWarehouses(canRead);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const [cameras, setCameras] = useState<CameraView[]>([]);
  const [loading, setLoading] = useState(false);
  const [enlargedCam, setEnlargedCam] = useState<CameraView | null>(null);

  // Tabs: live (màn giám sát) | config (quản lý cấu hình)
  const [activeTab, setActiveTab] = useState<"live" | "config">("live");

  useEffect(() => {
    if (warehouses.length > 0 && !selectedWarehouseId) {
      const preferred =
        workspaceWarehouse &&
        workspaceWarehouse !== WorkspaceScope.Unselected &&
        warehouses.some((w) => w.id === workspaceWarehouse)
          ? workspaceWarehouse
          : warehouses[0].id;
      setSelectedWarehouseId(preferred);
    }
  }, [warehouses, selectedWarehouseId, workspaceWarehouse]);

  const loadCameras = () => {
    if (!selectedWarehouseId) return;
    setLoading(true);
    api<CameraView[]>(`${ApiRoute.Cameras}?warehouseId=${selectedWarehouseId}`)
      .then((data) => setCameras(data))
      .catch(() => setCameras([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCameras();
  }, [selectedWarehouseId]);

  if (!canRead) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Bạn chưa được cấp quyền xem giám sát camera an ninh.
      </div>
    );
  }

  // Camera được hiển thị khi đã có IP hoặc có luồng stream hợp lệ
  const configuredCameras = cameras.filter(
    (c) =>
      Boolean(c.ipAddress && c.ipAddress.trim()) ||
      (c.streamType !== CameraStreamType.Unconfigured &&
        Boolean(c.streamUrl && c.streamUrl.trim())),
  );

  return (
    <div className="w-full space-y-4">
      {/* Tiêu đề trang */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Giám sát camera an ninh
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Hệ thống quản lý video đa kênh phục vụ POC SASCO
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadCameras}
            disabled={loading}
            className="gap-1.5 text-xs font-medium h-8"
          >
            <RotateCw className={cn("size-3.5", loading && "animate-spin")} />
            Làm mới
          </Button>
        </div>
      </div>

      {/* Dãy thẻ KPI tổng quan trạng thái camera */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {/* Card 1: Camera đã cấu hình hiển thị */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary">
            <Video className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Camera hiển thị</p>
            <p className="text-sm font-bold text-slate-800 truncate mt-0.5">
              {configuredCameras.length} / {cameras.length} camera
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Chỉ hiện camera có IP
            </p>
          </div>
        </div>

        {/* Card 2: Đang phát trực tiếp */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg",
              configuredCameras.length > 0 ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500",
            )}
          >
            <Radio className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Luồng trực tiếp</p>
            <p
              className={cn(
                "text-sm font-bold truncate mt-0.5",
                configuredCameras.length > 0 ? "text-emerald-700" : "text-slate-600",
              )}
            >
              {configuredCameras.length > 0 ? "Đang kết nối" : "Chờ nhập IP"}
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {configuredCameras.length > 0 ? "Sẵn sàng giám sát" : "Cần nhập IP camera"}
            </p>
          </div>
        </div>

        {/* Card 3: Camera cổng RFID */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary">
            <DoorClosed className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Cổng kiểm soát RFID</p>
            <p className="text-sm font-bold text-slate-800 truncate mt-0.5">
              Đã liên kết cổng
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Kích hoạt khi có cảnh báo
            </p>
          </div>
        </div>

        {/* Card 4: Máy chủ lưu trữ NVR/VMS */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <Server className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Hạ tầng NVR / VMS</p>
            <p className="text-sm font-bold text-slate-800 truncate mt-0.5">
              TTPTPM
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Trực tiếp & xem lại
            </p>
          </div>
        </div>
      </div>

      {/* Thanh chọn cửa hàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-2xs backdrop-blur-xs">
        <div className="flex items-center gap-2 min-w-[280px]">
          <label className="text-xs font-semibold text-slate-600 whitespace-nowrap flex items-center gap-1.5">
            <Store className="size-3.5 text-primary" /> Cửa hàng / Kho giám sát:
          </label>
          <select
            value={selectedWarehouseId}
            onChange={(e) => setSelectedWarehouseId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>
        </div>
        <div className="text-[11px] text-slate-500">
          Thu ngân · Giao dịch · Kệ hàng · Cổng vào & lối ra
        </div>
      </div>

      {/* Tabs điều hướng */}
      <div className="flex items-center gap-1.5 border-b border-slate-200/80 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("live")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
            activeTab === "live"
              ? "bg-primary text-white shadow-2xs"
              : "bg-white/90 text-slate-600 hover:bg-slate-100 border border-slate-200/80",
          )}
        >
          <Video className="size-3.5" />
          Màn hình giám sát
          <span
            className={cn(
              "px-1.5 py-0.5 rounded-full text-[10px] font-bold",
              activeTab === "live"
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-700 border border-slate-200",
            )}
          >
            {configuredCameras.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("config")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
            activeTab === "config"
              ? "bg-primary text-white shadow-2xs"
              : "bg-white/90 text-slate-600 hover:bg-slate-100 border border-slate-200/80",
          )}
        >
          <Settings className="size-3.5" />
          Danh sách Camera
          <span
            className={cn(
              "px-1.5 py-0.5 rounded-full text-[10px] font-bold",
              activeTab === "config"
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-700 border border-slate-200",
            )}
          >
            {cameras.length}
          </span>
        </button>
      </div>

      {/* Nội dung Tab */}
      {activeTab === "live" ? (
        configuredCameras.length > 0 ? (
          <CameraGrid
            cameras={configuredCameras}
            onEnlarge={(cam) => setEnlargedCam(cam)}
          />
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
              <VideoOff className="size-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">
              Chưa có camera nào được cấu hình IP
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
              Chuyển sang tab Danh sách Camera để nhập địa chỉ IP và cổng kết nối.
            </p>
            <div className="mt-4">
              <Button
                type="button"
                onClick={() => setActiveTab("config")}
                className="text-xs font-semibold gap-1.5 bg-primary text-white hover:bg-primary/90"
              >
                <Settings className="size-3.5" />
                Mở Danh sách Camera
              </Button>
            </div>
          </div>
        )
      ) : (
        <CameraConfigTable
          warehouseId={selectedWarehouseId}
          cameras={cameras}
          onRefresh={loadCameras}
        />
      )}

      {/* Modal phóng to Camera */}
      {enlargedCam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-slate-950 shadow-2xl border border-white/20">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-white">
              <div className="flex items-center gap-2">
                <Video className="size-4.5 text-primary" />
                <span className="font-bold text-sm">{enlargedCam.name}</span>
                <span className="text-xs text-slate-400">({enlargedCam.code})</span>
              </div>
              <button
                type="button"
                onClick={() => setEnlargedCam(null)}
                className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="p-2">
              <CameraPlayer
                camera={enlargedCam}
                className="border-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
