import { useState } from "react";
import { AlertTriangle, Check, Pencil, Trash2, X, ScanLine, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ProductThumbnail } from "@/components/app/Avatar";
import { PosOrderStatus, PosScanStatus, type SalesOrderView, type ScannedEpcResult } from "@/lib/admin-api";
import { RFID_STATUS_LABEL } from "@/constants/rfid.constants";
import { RfidStatus } from "@/types/rfid.types";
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
  footer?: React.ReactNode | undefined;
}

const rfidStatusLabels: Record<RfidStatus, string> = {
  ...RFID_STATUS_LABEL,
  [RfidStatus.Created]: "Chưa nhập kho",
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  [PosOrderStatus.Draft]: "Đang tạo đơn",
  [PosOrderStatus.PendingPayment]: "Chờ thanh toán",
  [PosOrderStatus.Paid]: "Đã thanh toán",
  [PosOrderStatus.Cancelled]: "Đã hủy",
};

export function OrderLines({ order, scanResults, loading, onScan, onRemove, onEdit, reader: readerProp, footer }: OrderLinesProps) {
  const [editingEpc, setEditingEpc] = useState<string | null>(null);
  const [editedValue, setEditedValue] = useState("");
  const [scanInput, setScanInput] = useState("");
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
          productImage: line.productImage ?? null,
          tagId: tag.tagId,
        });
      }
    }
  }
  const scannedRows = Array.from(rowsByEpc.values());
  const orderEpcs = new Set(order.lines.flatMap((line) => line.epcs));
  const unknownRows = scannedRows.filter((item) => !item.tagId &&
    !orderEpcs.has(item.epc) && item.status === PosScanStatus.Rejected);
  const unknownEpcs = new Set(unknownRows.map((item) => item.epc));
  const productRows = scannedRows.filter((item) => !unknownEpcs.has(item.epc));
  const rejectedRows = productRows.filter((item) => !orderEpcs.has(item.epc) && item.status === PosScanStatus.Rejected);
  const invalidCount = rejectedRows.length;
  const rejectionReasons = [...new Set(rejectedRows.flatMap((item) => item.reason ? [item.reason] : []))];

  const header = (
    <header className="flex items-center justify-between gap-3 border-b border-slate-200/70 bg-slate-50/50 px-5 py-4">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold text-slate-800">Danh sách sản phẩm</h2>
        <span className="font-mono text-xs font-normal text-muted-foreground">({order.code})</span>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="text-xs text-muted-foreground font-medium">
          Trong đơn: <strong className="text-foreground">{totalQty}</strong> món · Đã quét: <strong className="text-foreground">{scannedRows.length}</strong> mã RFID
        </span>
        <StatusBadge status={ORDER_STATUS_LABELS[order.status] || order.status} />
      </div>
    </header>
  );

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-xs">
      {header}
      {/* Thanh quét mã tích hợp trực tiếp trên danh sách - Thu ngân không phải cuộn trang */}
      {isOrderEditable && onScan && (
        <div className="p-3 bg-slate-50 border-b border-slate-200/80 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                placeholder="Quét hoặc nhập mã RFID"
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
          </div>
        </div>
      )}

      <div className="p-4">
        {unknownRows.length > 0 && (
          <details className="mb-3 rounded-lg border border-border bg-muted/35 px-3.5 py-2.5 text-sm">
            <summary className="cursor-pointer font-medium">
              Nhật ký quét · {unknownRows.length} mã RFID chưa nhận dạng
            </summary>
            <ul className="mt-2 max-h-40 divide-y divide-border overflow-y-auto text-xs">
              {unknownRows.map(({ epc, reason }) => (
                <li key={epc} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                  <code className="break-all font-semibold">{epc}</code>
                  <span className="text-muted-foreground">{reason || "Mã RFID chưa được đăng ký trong hệ thống"}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {productRows.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            Chưa có sản phẩm. Hãy quét hoặc dán mã RFID ở ô bên trên để thêm vào đơn hàng.
          </div>
        ) : (
          <div className="space-y-4">
            {invalidCount > 0 && (
              <div role="status" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-1">
                  <p className="font-semibold">{invalidCount} mã RFID bị từ chối</p>
                  {rejectionReasons.slice(0, 3).map((reason) => <p key={reason}>{reason}</p>)}
                  {(rejectionReasons.length > 3 || !rejectionReasons.length) && (
                    <p>Xem lý do theo từng mã trong danh sách bên dưới.</p>
                  )}
                </div>
              </div>
            )}
            <div className="overflow-x-auto max-h-[440px] overflow-y-auto border border-slate-200/80 rounded-lg">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-slate-600 font-medium">
                  <tr>
                    <th className="py-2.5 px-3">Mã RFID</th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap w-24">Ảnh</th>
                    <th className="py-2.5 px-3">Sản phẩm</th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap">Trạng thái RFID</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap w-36 max-w-[144px]">Kết quả</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap min-w-[100px]">Đơn giá</th>
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap w-20">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {productRows.map((item) => {
                    const includedInOrder = orderEpcs.has(item.epc);
                    const isInvalid = !includedInOrder && item.status === PosScanStatus.Rejected;
                    return (
                      <tr key={item.epc} className={isInvalid ? "bg-rose-50/80 hover:bg-rose-100/80" : "hover:bg-slate-50/50"}>
                        <td className={`py-3 px-3 font-mono text-[11px] ${isInvalid ? "border-l-4 border-l-rose-500 font-semibold text-rose-900" : ""}`}>{item.epc}</td>
                        <td className="py-2.5 px-2.5 text-center">
                          <div className="flex items-center justify-center">
                            <ProductThumbnail
                              name={item.skuName || "Sản phẩm"}
                              sku={item.skuCode}
                              image={item.productImage}
                              className="size-16 sm:size-[72px] max-w-none rounded-xl border border-slate-200/90 bg-white p-0.5 shadow-xs ring-1 ring-slate-900/5"
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className={`font-medium ${isInvalid ? "text-rose-950" : "text-slate-900"}`}>{item.skuName || "Chưa xác định sản phẩm"}</div>
                          {item.skuCode && <div className={`font-mono text-[11px] mt-0.5 ${isInvalid ? "text-rose-700" : "text-muted-foreground"}`}>{item.skuCode}</div>}
                        </td>
                        <td className="py-3 px-2.5 text-center">
                          <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-medium ${isInvalid
                              ? "bg-rose-100 text-rose-800 ring-1 ring-rose-300"
                              : item.tagStatus === RfidStatus.InStock
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}>
                            {item.tagStatus ? rfidStatusLabels[item.tagStatus] ?? "Trạng thái không xác định" : "Không tìm thấy mã RFID"}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 w-36 max-w-[144px] leading-snug">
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
                                {item.reason || "Không đủ điều kiện bán"}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-right text-slate-700 font-mono whitespace-nowrap min-w-[100px]">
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

            {!footer && (
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                <span className="text-xs font-semibold text-slate-700">Tổng tiền thanh toán (VND):</span>
                <span className="text-base font-bold text-primary font-mono">
                  {formatMoney(order.totalAmount)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {footer}
    </section>
  );
}
