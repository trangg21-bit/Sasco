import { useState } from "react";
import { AlertTriangle, Check, Pencil, Trash2, X, ScanLine, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/app/PageHeader";
import { PosScanStatus, RfidStatus, type SalesOrderView, type ScannedEpcResult } from "@/lib/admin-api";
import { useDeviceManager } from "@/features/devices";
import { cn } from "@/lib/utils";

interface OrderLinesProps {
  order: SalesOrderView;
  scanResults: ScannedEpcResult[];
  loading: boolean;
  onScan?: (epcs: string[]) => void | Promise<unknown>;
  onRemove: (epc: string, tagId: string | undefined, includedInOrder: boolean) => void;
  onEdit: (oldEpc: string, newEpc: string) => void;
  reader?: { connected: boolean; connecting?: boolean; error?: string | null };
}

const rfidStatusLabels: Record<string, string> = {
  [RfidStatus.Created]: "Chưa nhập kho",
  [RfidStatus.InStock]: "Trong kho",
  [RfidStatus.Sold]: "Đã bán",
  [RfidStatus.Lost]: "Thất lạc",
  [RfidStatus.Void]: "Ngưng sử dụng",
};

export function OrderLines({ order, scanResults, loading, onScan, onRemove, onEdit, reader: readerProp }: OrderLinesProps) {
  const [editingEpc, setEditingEpc] = useState<string | null>(null);
  const [editedValue, setEditedValue] = useState("");
  const [scanInput, setScanInput] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const { rfidDesktop, openDeviceManager } = useDeviceManager();
  const reader = readerProp ?? rfidDesktop;
  const formatMoney = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00A0₫";

  const handleScan = () => {
    if (!onScan) return;
    const list = scanInput
      .split(/[\r\n,\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0);
    if (list.length === 0) return;
    onScan(list);
    setScanInput("");
  };

  const isOrderEditable = order.status === "draft" || order.status === "pending_payment";

  const totalQty = order.lines.reduce((sum, l) => sum + l.quantity, 0);
  const rowsByEpc = new Map<string, ScannedEpcResult>();

  // scanResults are newest first, so keep the latest result for each EPC.
  for (const result of scanResults) {
    if (!rowsByEpc.has(result.epc)) rowsByEpc.set(result.epc, result);
  }
  for (const line of order.lines) {
    for (const tag of line.rfidTags) {
      if (!rowsByEpc.has(tag.epc)) {
        rowsByEpc.set(tag.epc, {
          epc: tag.epc,
          status: PosScanStatus.Accepted,
          tagStatus: tag.status,
          skuId: line.skuId,
          skuCode: line.skuCode,
          skuName: line.skuName,
          unit: line.unit ?? null,
          unitPrice: line.unitPrice,
          tagId: tag.tagId,
        });
      }
    }
  }
  const scannedRows = Array.from(rowsByEpc.values());
  const orderEpcs = new Set(order.lines.flatMap((line) => line.epcs));
  const invalidCount = scannedRows.filter((item) => !orderEpcs.has(item.epc) && item.status === PosScanStatus.Rejected).length;

  return (
    <Panel
      title="Danh sách sản phẩm"
      action={
        <span className="text-xs text-muted-foreground font-medium">
          Trong đơn: <strong className="text-foreground">{totalQty}</strong> món · Đã quét: <strong className="text-foreground">{scannedRows.length}</strong> mã RFID
        </span>
      }
    >
      {/* Thanh quét mã tích hợp trực tiếp trên danh sách - Thu ngân không phải cuộn trang */}
      {isOrderEditable && onScan && (
        <div className="p-3 bg-slate-50 border-b border-slate-200/80 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                placeholder="Quét hoặc nhập mã RFID (nhấn Enter để thêm)..."
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleScan();
                  }
                }}
                className="h-9 bg-white font-mono text-xs pr-9 uppercase"
                disabled={loading}
                autoFocus
              />
              <ScanLine className="size-4 text-muted-foreground absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <Button
              type="button"
              size="sm"
              className="h-9 text-xs px-3.5"
              onClick={handleScan}
              disabled={loading || !scanInput.trim()}
            >
              {loading ? "Đang quét..." : "Quét sản phẩm"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(
                "h-9 text-xs transition-colors",
                reader.connected
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-300"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => openDeviceManager("rfid-desktop")}
              title="Quản lý kết nối đầu đọc RFID tại màn hình thiết bị"
            >
              <Radio className={cn("size-3.5 mr-1.5", reader.connected ? "text-emerald-600 animate-pulse" : "text-muted-foreground")} />
              {reader.connected ? "RFID: Đang sẵn sàng" : "Quản lý RFID..."}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setShowBulk(!showBulk)}
              title="Mở rộng hộp dán nhiều mã RFID"
            >
              {showBulk ? "Thu gọn hộp dán" : "Dán nhiều mã ▾"}
            </Button>
          </div>

          {showBulk && (
            <div className="pt-1.5 space-y-2">
              <Textarea
                placeholder="Dán danh sách mã RFID (xuống dòng hoặc ngăn cách bằng dấu phẩy)..."
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                className="font-mono text-xs h-20 uppercase resize-none bg-white"
                disabled={loading}
              />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Đã nhận diện: <strong className="text-foreground">{scanInput.split(/[\r\n,\s]+/).filter(Boolean).length}</strong> mã
                </span>
                {scanInput && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setScanInput("")} className="h-6 text-xs px-2 text-rose-600 hover:text-rose-700">
                    Xóa trắng
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="p-4">
        {scannedRows.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            Chưa có sản phẩm. Hãy quét hoặc dán mã RFID ở ô bên trên để thêm vào đơn hàng.
          </div>
        ) : (
          <div className="space-y-4">
            {invalidCount > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                <AlertTriangle className="size-4 shrink-0" />
                Có {invalidCount} mã RFID không hợp lệ. Xem lý do trong danh sách bên dưới.
              </div>
            )}
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto border border-slate-200/80 rounded-lg">
          <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-slate-600 font-medium">
                  <tr>
                    <th className="py-2.5 px-3">Mã RFID</th>
                    <th className="py-2.5 px-3">Sản phẩm</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Trạng thái RFID</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Kết quả</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap min-w-[120px]">Đơn giá</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap w-24">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scannedRows.map((item) => {
                    const includedInOrder = orderEpcs.has(item.epc);
                    const isInvalid = !includedInOrder && item.status === PosScanStatus.Rejected;
                    return (
                    <tr key={item.epc} className={isInvalid ? "bg-rose-50/80 hover:bg-rose-100/80" : "hover:bg-slate-50/50"}>
                      <td className={`py-3 px-3 font-mono text-[11px] ${isInvalid ? "border-l-4 border-l-rose-500 font-semibold text-rose-900" : ""}`}>{item.epc}</td>
                      <td className="py-3 px-3">
                        <div className={`font-medium ${isInvalid ? "text-rose-950" : "text-slate-900"}`}>{item.skuName || "Chưa xác định sản phẩm"}</div>
                        {item.skuCode && <div className={`font-mono text-[11px] mt-0.5 ${isInvalid ? "text-rose-700" : "text-muted-foreground"}`}>{item.skuCode}</div>}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-medium ${
                          isInvalid
                            ? "bg-rose-100 text-rose-800 ring-1 ring-rose-300"
                            : item.tagStatus === RfidStatus.InStock
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}>
                          {item.tagStatus ? rfidStatusLabels[item.tagStatus] ?? item.tagStatus : "Không tìm thấy mã RFID"}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {includedInOrder ? (
                          <span className="font-medium text-emerald-700">Đã thêm vào đơn</span>
                        ) : item.status === PosScanStatus.Accepted ? (
                          <span className="font-medium text-emerald-700">Đủ điều kiện bán</span>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1 font-semibold text-rose-800">
                              <AlertTriangle className="size-3.5 shrink-0" /> Không hợp lệ
                            </div>
                            <div className="text-[11px] text-rose-700">
                              {item.reason ? item.reason.replace(/\btem\b/gi, "Mã RFID") : "Không đủ điều kiện bán"}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 font-mono whitespace-nowrap min-w-[120px]">
                        {item.unitPrice ? formatMoney(item.unitPrice) : "-"}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-center">
                        {editingEpc === item.epc ? (
                          <div className="flex min-w-[220px] items-center gap-1">
                            <Input
                              value={editedValue}
                              onChange={(event) => setEditedValue(event.target.value.toUpperCase())}
                              className="h-8 font-mono text-[11px]"
                              aria-label="Mã RFID mới"
                              disabled={loading}
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8 text-emerald-700"
                              aria-label="Lưu mã RFID"
                              disabled={loading || !editedValue.trim() || editedValue.trim().toUpperCase() === item.epc}
                              onClick={() => {
                                onEdit(item.epc, editedValue.trim().toUpperCase());
                                setEditingEpc(null);
                              }}
                            >
                              <Check className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              aria-label="Hủy sửa mã RFID"
                              disabled={loading}
                              onClick={() => setEditingEpc(null)}
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-1">
                            {item.status === PosScanStatus.Rejected && !includedInOrder && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-8 text-slate-600"
                                aria-label="Chỉnh sửa mã RFID"
                                title="Sửa mã RFID rồi quét lại"
                                disabled={loading}
                                onClick={() => {
                                  setEditedValue(item.epc);
                                  setEditingEpc(item.epc);
                                }}
                              >
                                <Pencil className="size-4" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8 text-rose-600"
                              aria-label="Xóa sản phẩm"
                              title="Xóa sản phẩm"
                              disabled={loading}
                              onClick={() => onRemove(item.epc, item.tagId, includedInOrder)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700">Tổng tiền thanh toán (VND):</span>
              <span className="text-base font-bold text-primary font-mono">
                {formatMoney(order.totalAmount)}
              </span>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
