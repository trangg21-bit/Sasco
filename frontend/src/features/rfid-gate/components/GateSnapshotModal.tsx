import { useState } from "react";
import { Camera, Check, Copy, Download, ExternalLink, MapPin, ShieldAlert, Video } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiUrl, type RfidGateAlertView } from "@/lib/admin-api";
import { copyToClipboard } from "@/lib/clipboard";
import {
  GATE_STATUS_LABEL,
  GATE_STATUS_TONE,
  type GateReadItem,
  type GateSnapshotItem,
} from "../types";

export function GateSnapshotModal({
  item,
  open,
  onClose,
  onViewVideo,
}: {
  item: GateSnapshotItem | GateReadItem | RfidGateAlertView | null;
  open: boolean;
  onClose: () => void;
  onViewVideo?: (alert: RfidGateAlertView) => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!item) return null;

  const epc = item.epc;
  const time =
    "lastSeenAt" in item && item.lastSeenAt instanceof Date
      ? item.lastSeenAt.toLocaleString("vi-VN")
      : "lastReadAt" in item && typeof item.lastReadAt === "string"
        ? new Date(item.lastReadAt).toLocaleString("vi-VN")
        : "time" in item && item.time
          ? new Date(item.time).toLocaleString("vi-VN")
          : new Date().toLocaleString("vi-VN");

  const cameraName =
    ("cameraName" in item && item.cameraName) || "Camera Cổng chính (CAM-01)";
  const gateName = ("gateName" in item && item.gateName) || "Cổng chính";
  const warehouseName =
    ("warehouseName" in item && item.warehouseName) || "Cửa hàng Miễn thuế T2";
  const productName =
    ("productName" in item && item.productName) ||
    ("skuName" in item && item.skuName) ||
    "Chưa định danh SKU";
  const skuCode = "skuCode" in item ? item.skuCode : undefined;

  const status = item.status;
  const statusLabel =
    ("statusLabel" in item && item.statusLabel) ||
    (status && (GATE_STATUS_LABEL as Record<string, string>)[status]) ||
    status ||
    "Đang quét";
  const tone =
    ("tone" in item && item.tone) ||
    (status && (GATE_STATUS_TONE as Record<string, any>)[status]) ||
    "neutral";

  // Đường dẫn ảnh snapshot
  const rawUrl =
    ("snapshotUrl" in item && item.snapshotUrl) ||
    `/api/rfid-gate/snapshot?epc=${encodeURIComponent(epc)}&gateName=${encodeURIComponent(gateName)}&status=${encodeURIComponent(status || "")}&time=${encodeURIComponent(new Date().toISOString())}`;

  const fullImageUrl = rawUrl.startsWith("http") ? rawUrl : apiUrl(rawUrl.replace(/^\/api/, ""));

  async function handleCopyEpc() {
    const success = await copyToClipboard(epc);
    if (success) {
      setCopied(true);
      toast.success(`Đã sao chép mã EPC: ${epc}`);
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error("Không thể sao chép mã EPC");
    }
  }

  async function handleDownloadSnapshot() {
    try {
      const response = await fetch(fullImageUrl);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      const cleanFileName = `snapshot-cctv-${epc.slice(0, 12)}-${Date.now()}.svg`;
      link.download = cleanFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
      toast.success(`Đã tải xuống ảnh snapshot: ${cleanFileName}`);
    } catch {
      window.open(fullImageUrl, "_blank");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-[820px] flex-col gap-0 overflow-hidden rounded-2xl p-0 border-slate-200">
        <DialogHeader className="shrink-0 border-b border-border bg-slate-900 px-5 py-3.5 pr-12 text-left text-white">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <Camera className="size-5" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-base font-bold text-white">
                  Ảnh chụp camera an ninh (CCTV Snapshot)
                </DialogTitle>
                <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-400 border border-red-500/30">
                  ● REC SNAPSHOT
                </span>
              </div>
              <DialogDescription className="flex items-center gap-2 text-xs font-normal text-slate-300">
                <MapPin className="size-3 shrink-0 text-sky-400" />
                <span>{warehouseName} • {gateName}</span>
                <span>•</span>
                <span>{cameraName}</span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-950 flex flex-col items-center">
          {/* Khung hiển thị ảnh CCTV Snapshot */}
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-slate-800 shadow-2xl flex items-center justify-center">
            <img
              src={fullImageUrl}
              alt={`Camera snapshot ${epc}`}
              className="w-full h-full object-contain"
            />
          </div>

          {/* Bảng chi tiết thông tin thời điểm quét */}
          <div className="w-full mt-4 rounded-xl bg-slate-900/90 border border-slate-800/80 p-3.5 text-xs text-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Mã thẻ EPC (RFID)
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sky-400 text-sm select-all">
                    {epc}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyEpc}
                    className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition"
                    title="Sao chép EPC"
                  >
                    {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Trạng thái phân loại
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={statusLabel} tone={tone} />
                  {status === "unpaid" && (
                    <span className="flex items-center gap-1 text-[11px] text-red-400 font-semibold">
                      <ShieldAlert className="size-3.5" /> Báo động vi phạm
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Sản phẩm / SKU
                </div>
                <div className="font-semibold text-white">
                  {productName}
                  {skuCode && (
                    <span className="ml-1.5 font-mono text-slate-400 text-[11px] font-normal">
                      ({skuCode})
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Thời điểm quét camera ghi nhận
                </div>
                <div className="font-mono text-slate-300 font-semibold">
                  {time}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            Ảnh lưu trữ chứng cứ an ninh tự động ghi lại khi thẻ RFID kích hoạt cổng.
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadSnapshot}
              className="gap-1.5 text-xs font-semibold"
            >
              <Download className="size-3.5" /> Tải ảnh snapshot
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              className="text-xs"
            >
              Đóng
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
