import { Camera, Copy, Radio, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/lib/clipboard";
import { GateReadItem } from "../types";

export function RealtimeReadStream({
  items,
  onClear,
  readerConnected,
  onOpenSnapshot,
}: {
  items: GateReadItem[];
  onClear: () => void;
  readerConnected: boolean;
  onOpenSnapshot?: (item: GateReadItem) => void;
}) {
  async function handleCopy(text: string) {
    const success = await copyToClipboard(text);
    if (success) {
      toast.success(`Đã sao chép mã ${text}`);
    } else {
      toast.error("Không thể sao chép");
    }
  }

  return (
    <Panel
      title={
        <div className="flex items-center gap-2.5">
          <Radio className={`size-4 ${readerConnected ? "text-success animate-pulse" : "text-slate-400"}`} />
          <span className="font-semibold text-slate-800">
            Nhật ký đọc thẻ theo thời gian thực (Phiên hiện tại)
          </span>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
            {items.length} thẻ
          </span>
        </div>
      }
      action={
        items.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClear}
            className="text-xs text-muted-foreground hover:text-destructive gap-1.5"
          >
            <Trash2 className="size-3.5" /> Xóa danh sách
          </Button>
        ) : undefined
      }
    >
      <div className="max-h-[460px] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-slate-200/80 bg-slate-50/95 text-[11px] font-bold uppercase tracking-wider text-slate-600 backdrop-blur-xs">
            <tr>
              <th className="w-24 px-3 py-2.5 whitespace-nowrap">Thời điểm</th>
              <th className="px-3 py-2.5 whitespace-nowrap">Sản phẩm / EPC</th>
              <th className="px-3 py-2.5 whitespace-nowrap">Trạng thái</th>
              <th className="w-20 px-3 py-2.5 text-center whitespace-nowrap">Ảnh</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-14 text-center px-4">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="grid size-12 place-items-center rounded-2xl bg-blue-50 text-primary">
                      <Radio className="size-6 animate-pulse" />
                    </div>
                    <p className="font-semibold text-slate-800 text-sm">
                      {readerConnected
                        ? "Cổng serial đã mở. Chưa có thẻ trong nhật ký giám sát."
                        : "Thiết bị chưa kết nối. Bấm 'Kết nối thiết bị' ở thanh trên để bắt đầu."}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md">
                      Khi thẻ di chuyển qua vùng đọc anten, mã EPC sẽ được trích xuất và đối chiếu trạng thái thanh toán ngay lập tức.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr
                  key={item.epc}
                  className={`transition-colors ${
                    item.status === "unpaid"
                      ? "bg-red-50/60 hover:bg-red-100/50"
                      : "hover:bg-slate-50/80"
                  }`}
                >
                  <td className="px-3 py-2.5 whitespace-nowrap text-xs font-mono text-slate-600 align-top">
                    {item.lastSeenAt.toLocaleTimeString("vi-VN")}
                  </td>
                  <td className="px-3 py-2.5 min-w-0 align-top">
                    <p className="font-semibold text-slate-900 text-xs truncate">
                      {item.productName || item.skuName || (
                        <span className="font-normal text-slate-400">Chưa định danh SKU</span>
                      )}
                    </p>
                    <div className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-600">
                      <span>{item.epc}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.epc)}
                        title="Sao chép EPC"
                        className="opacity-40 hover:opacity-100 transition-opacity p-0.5"
                      >
                        <Copy className="size-3" />
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <StatusBadge status={item.statusLabel} tone={item.tone} />
                    {item.message && (
                      <p className="mt-1 text-[11px] text-slate-500 line-clamp-1" title={item.message}>
                        {item.message}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center whitespace-nowrap align-middle">
                    <button
                      type="button"
                      onClick={() => onOpenSnapshot?.(item)}
                      className="group relative inline-flex items-center justify-center w-14 h-9 rounded-md overflow-hidden border border-slate-200 bg-slate-950 shadow-2xs transition-transform hover:scale-105 hover:ring-2 hover:ring-sky-500 cursor-pointer"
                      title="Bấm để xem chi tiết ảnh chụp camera"
                    >
                      <img
                        src={
                          item.snapshotUrl ||
                          `/api/rfid-gate/snapshot?epc=${encodeURIComponent(item.epc)}&status=${encodeURIComponent(item.status)}&time=${encodeURIComponent(item.lastSeenAt.toISOString())}`
                        }
                        alt="CCTV"
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                        <Camera className="size-3.5 text-sky-300" />
                      </div>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
