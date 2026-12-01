import { useState } from "react";
import { DoorClosed, History, Radio, ShieldAlert, Store, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { GateAlertHistoryTable } from "./components/GateAlertHistoryTable";
import { GateCameraPanel } from "./components/GateCameraPanel";
import { RealtimeReadStream } from "./components/RealtimeReadStream";
import { useGateMonitoring } from "./gate-monitoring-context";

export function RfidGatePage() {
  const { canRead, warehouses, selectedWarehouseId, setSelectedWarehouseId, gateName, setGateName, selectedWarehouse, readItems, setReadItems, activeAlerts, setResolvingAlert, setPlaybackAlert, setSnapshotItem, backendOnline, connected, connecting, serialError, lastReceivedAt, frameCount, baudRate } = useGateMonitoring();
  const [activeTab, setActiveTab] = useState<"realtime" | "history">("realtime");

  if (!canRead) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Bạn chưa được cấp quyền giám sát cổng an ninh RFID.
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      {/* Tiêu đề & Nút thao tác */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Giám sát cổng ra RFID
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Hệ thống kiểm soát an ninh hàng hóa thời gian thực (EAS / POC KB5, KB6)
          </p>
        </div>
      </div>

      {/* Dãy thẻ KPI tổng quan trạng thái hệ thống - font size vừa phải, thanh lịch */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {/* Card 1: Máy đọc Carina */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg",
              connected ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600",
            )}
          >
            <Radio className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Thiết bị đọc RFID</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={cn(
                  "size-2 rounded-full shrink-0",
                  connected ? "bg-emerald-500 animate-ping" : "bg-slate-400",
                )}
              />
              <span
                className={cn(
                  "text-sm font-bold truncate",
                  connected ? "text-emerald-700" : "text-slate-700",
                )}
              >
                {connected ? "ĐÃ MỞ CỔNG SERIAL" : "CHƯA KẾT NỐI"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {connected ? `Baud ${baudRate} · 8N1` : "Mở Quản lý thiết bị ngoại vi để kết nối"}
            </p>
          </div>
        </div>

        {/* Card 2: Cảnh báo chưa xử lý */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg",
              activeAlerts.length > 0 ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600",
            )}
          >
            <ShieldAlert className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Cảnh báo chưa xử lý</p>
            <p
              className={cn(
                "text-sm font-bold truncate mt-0.5",
                activeAlerts.length > 0 ? "text-red-600" : "text-emerald-700",
              )}
            >
              {activeAlerts.length} vi phạm
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {activeAlerts.length > 0 ? "Phát hiện hàng chưa thanh toán" : "Khu vực cổng an toàn"}
            </p>
          </div>
        </div>

        {/* Card 3: Thẻ đã quét trong phiên */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary">
            <Tag className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Thẻ đã đọc trong phiên</p>
            <p className="text-sm font-bold text-slate-800 truncate mt-0.5">
              {readItems.length} thẻ
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {connected && frameCount > 0 ? `${frameCount} bản tin EPC hợp lệ` : "Chưa nhận EPC trong kết nối hiện tại"}
            </p>
          </div>
        </div>

        {/* Card 4: Vị trí kiểm soát */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-2xs">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary">
            <DoorClosed className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500 truncate">Vị trí kiểm soát</p>
            <p className="text-sm font-bold text-slate-800 truncate mt-0.5" title={gateName || "Cổng chính"}>
              {gateName || "Cổng chính"}
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5" title={selectedWarehouse?.name || "Chưa chọn kho"}>
              {selectedWarehouse?.name || "Chưa chọn kho"}
            </p>
          </div>
        </div>
      </div>

      {/* Thanh cấu hình vị trí & Trạng thái phần cứng */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-2xs backdrop-blur-xs">
        <div className="flex flex-wrap items-center gap-4 flex-1">
          {/* Chọn kho / cửa hàng */}
          <div className="flex items-center gap-2 min-w-[280px]">
            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap flex items-center gap-1.5">
              <Store className="size-3.5 text-primary" /> Cửa hàng / Kho giám sát:
            </label>
            <select
              disabled={connected || connecting}
              value={selectedWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>

          {/* Tên cổng */}
          <div className="flex items-center gap-2 min-w-[240px]">
            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap flex items-center gap-1.5">
              <DoorClosed className="size-3.5 text-primary" /> Cổng giám sát:
            </label>
            <input
              type="text"
              disabled={connected || connecting}
              value={gateName}
              onChange={(e) => setGateName(e.target.value)}
              placeholder="VD: Cổng chính, Cổng phụ..."
              className="w-52 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Thông báo lỗi Serial nếu có */}
        {serialError && (
          <div className="w-full rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-1.5 text-xs text-destructive">
            {serialError}
          </div>
        )}

        {/* Trạng thái backend offline nếu có */}
        {!backendOnline && (
          <div className="w-full rounded-lg bg-warning/10 border border-warning/30 px-3 py-1.5 text-xs text-warning">
            Không thể xác minh với máy chủ. Các thẻ bị lỗi được hiển thị là Chưa xác minh; cần kiểm tra lại.
          </div>
        )}
      </div>

      {/* Tabs điều hướng giữa Quét trực tiếp và Lịch sử cảnh báo */}
      <div className="flex items-center gap-1.5 border-b border-slate-200/80 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("realtime")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
            activeTab === "realtime"
              ? "bg-primary text-white shadow-2xs"
              : "bg-white/90 text-slate-600 hover:bg-slate-100 border border-slate-200/80",
          )}
        >
          <Radio className="size-3.5" />
          Nhật ký quét trực tiếp (Real-time)
          <span
            className={cn(
              "px-1.5 py-0.5 rounded-full text-[10px] font-bold",
              activeTab === "realtime"
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-700 border border-slate-200",
            )}
          >
            {readItems.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
            activeTab === "history"
              ? "bg-primary text-white shadow-2xs"
              : "bg-white/90 text-slate-600 hover:bg-slate-100 border border-slate-200/80",
          )}
        >
          <History className="size-3.5" />
          Lịch sử cảnh báo cổng (Cơ sở dữ liệu)
        </button>
      </div>

      {/* Nội dung Tab + Camera giám sát chia đều 6/6 */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          {activeTab === "realtime" ? (
            <RealtimeReadStream
              items={readItems}
              onClear={() => setReadItems([])}
              readerConnected={connected}
              onOpenSnapshot={setSnapshotItem}
            />
          ) : (
            <GateAlertHistoryTable
              warehouseId={selectedWarehouseId}
              onResolve={(al) => setResolvingAlert(al)}
              onViewVideo={(al) => setPlaybackAlert(al)}
              onOpenSnapshot={(al) => setSnapshotItem(al)}
            />
          )}
        </div>

        <div className="min-w-0 lg:col-span-6">
          <GateCameraPanel warehouseId={selectedWarehouseId} />
        </div>
      </div>

    </div>
  );
}
