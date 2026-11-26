import { useState } from "react";
import { DoorClosed, History, Radio, ShieldAlert, Store, Tag, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { GateAlertHistoryTable } from "./components/GateAlertHistoryTable";
import { GateDiagnostics } from "./components/GateDiagnostics";
import { RealtimeReadStream } from "./components/RealtimeReadStream";
import { useGateMonitoring } from "./gate-monitoring-context";
import { CARINA_BAUD_RATES } from "@/lib/carina-reader";

export function RfidGatePage() {
  const { canRead, warehouses, selectedWarehouseId, setSelectedWarehouseId, gateName, setGateName, selectedWarehouse, readItems, setReadItems, activeAlerts, setResolvingAlert, setPlaybackAlert, setSnapshotItem, soundMuted, backendOnline, connected, connecting, serialError, lastRaw, rawHexPreview, lastReceivedAt, frameCount, baudRate, setBaudRate, connect, disconnect, handleToggleSound } = useGateMonitoring();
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
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleSound}
            className="gap-1.5 text-xs font-medium h-8"
          >
            {soundMuted ? (
              <>
                <VolumeX className="size-3.5 text-muted-foreground" /> Chuông: TẮT
              </>
            ) : (
              <>
                <Volume2 className="size-3.5 text-primary" /> Chuông: BẬT
              </>
            )}
          </Button>
          {connected ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={disconnect}
              className="gap-1.5 text-xs font-semibold h-8"
            >
              <Radio className="size-3.5" />
              Ngắt kết nối thiết bị
            </Button>
          ) : (
            <Button
              type="button"
              onClick={connect}
              disabled={connecting}
              size="sm"
              className="gap-1.5 text-xs font-semibold bg-primary text-primary-foreground h-8 hover:bg-primary/90"
            >
              <Radio className="size-3.5" />
              {connecting ? "Đang mở cổng..." : "Kết nối thiết bị (USB/COM)"}
            </Button>
          )}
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
              {connected ? `Baud ${baudRate} · 8N1` : "Bấm Kết nối để mở cổng"}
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-2xs backdrop-blur-xs">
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

        {/* Trạng thái cổng Carina & nút hành động */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            Baud (bps)
            <select
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-800 disabled:opacity-60"
              value={baudRate}
              disabled={connected || connecting}
              onChange={(event) => {
                const rate = CARINA_BAUD_RATES.find(value => String(value) === event.target.value);
                if (rate !== undefined) setBaudRate(rate);
              }}
            >
              {CARINA_BAUD_RATES.map(rate => <option key={rate} value={rate}>{rate}</option>)}
            </select>
          </label>
          <div
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border",
              connected
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-slate-100 border-slate-200 text-slate-600",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                connected ? "bg-emerald-500 animate-pulse" : "bg-slate-400",
              )}
            />
            <span>
              {connected
                ? frameCount > 0
                  ? "Đã nhận EPC hợp lệ"
                  : lastReceivedAt
                    ? "Có dữ liệu serial · Chưa nhận EPC hợp lệ"
                    : "Đã mở cổng · Chưa nhận dữ liệu"
                : "Thiết bị chưa kết nối"}
            </span>
          </div>

          {connected ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={disconnect}
              className="text-xs font-semibold h-7 px-3 shadow-2xs"
            >
              Ngắt kết nối
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={connect}
              disabled={connecting}
              className="text-xs font-semibold h-7 px-3 bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90"
            >
              {connecting ? "Đang mở..." : "Kết nối thiết bị"}
            </Button>
          )}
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

      {/* Nội dung Tab */}
      {activeTab === "realtime" ? (
        <div className="space-y-5">
          <RealtimeReadStream
            items={readItems}
            onClear={() => setReadItems([])}
            readerConnected={connected}
            onOpenSnapshot={setSnapshotItem}
          />

          <GateDiagnostics
            warehouseId={selectedWarehouseId}
            connected={connected}
            baudRate={baudRate}
            lastRaw={lastRaw}
            rawHexPreview={rawHexPreview}
            lastReceivedAt={lastReceivedAt}
            frameCount={frameCount}
          />
        </div>
      ) : (
        <GateAlertHistoryTable
          warehouseId={selectedWarehouseId}
          onResolve={(al) => setResolvingAlert(al)}
          onViewVideo={(al) => setPlaybackAlert(al)}
          onOpenSnapshot={(al) => setSnapshotItem(al)}
        />
      )}

    </div>
  );
}
