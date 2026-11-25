import { useState } from "react";
import { CreditCard, FileText, Ban, CheckCircle2, XCircle, Clock, RefreshCw, ReceiptText, ShoppingBag, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { CheckoutDialog } from "./CheckoutDialog";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { PosOrderStatus, type SalesOrderView } from "@/lib/admin-api";
import { cn } from "@/lib/utils";

interface PaymentPanelProps {
  order: SalesOrderView | null;
  loading: boolean;
  onStartPayment: (method: "qr" | "card") => Promise<{ attemptId: string; amount: number; method: string; qrData?: string; paymentUrl?: string; expiresAt?: string } | null>;
  onSimulate: (attemptId: string, success: boolean, reason?: string) => Promise<unknown>;
  onCheckEpayPayment: (attemptId: string, silent?: boolean) => Promise<unknown>;
  onCancel: () => Promise<unknown>;
  onHold?: (() => void | Promise<unknown>) | undefined;
  onReceiptOpen: (mode?: "invoice" | "receipt") => void;
  onNewOrder?: (() => void) | undefined;
  /** Khi true: không bọc trong Panel, render nội dung trực tiếp (nhúng vào card chung) */
  embedded?: boolean | undefined;
}

const STATUS_LABELS: Record<string, string> = {
  [PosOrderStatus.Draft]: "Đang tạo đơn",
  [PosOrderStatus.PendingPayment]: "Chờ thanh toán",
  [PosOrderStatus.Paid]: "Đã thanh toán",
  [PosOrderStatus.Cancelled]: "Đã hủy",
};

const formatMoney = (val: number) =>
  new Intl.NumberFormat("vi-VN").format(val) + " ₫";

export function PaymentPanel({
  order,
  loading,
  onStartPayment,
  onSimulate,
  onCheckEpayPayment,
  onCancel,
  onHold,
  onReceiptOpen,
  onNewOrder,
  embedded,
}: PaymentPanelProps) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  if (!order) {
    if (embedded) return null;
    return (
      <Panel title="Thanh toán đơn hàng">
        <div className="p-8 flex flex-col items-center justify-center text-center space-y-3">
          <div className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            <CreditCard className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Chờ mở giao dịch</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              Hãy tiếp nhận hành khách và thêm sản phẩm vào đơn hàng để mở các tùy chọn thanh toán.
            </p>
          </div>
        </div>
      </Panel>
    );
  }

  const isEditable = order.status === PosOrderStatus.Draft || order.status === PosOrderStatus.PendingPayment;
  const isPaid = order.status === PosOrderStatus.Paid;
  const isCancelled = order.status === PosOrderStatus.Cancelled;
  const hasItems = order.lines.length > 0;
  const totalQuantity = order.lines.reduce((sum, l) => sum + l.quantity, 0);
  const totalRfid = order.lines.reduce((sum, l) => sum + (l.rfidTags?.length || l.epcs?.length || 0), 0);

  const body = (
    <>
      {/* Hộp tổng tiền thanh toán: Chữ 1 bên, giá tiền 1 bên */}
      <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/70 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          {/* Cột trái: Tiêu đề + thông tin đơn */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Tổng tiền thanh toán
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="size-3 text-emerald-600" />
                Miễn thuế (0% VAT)
              </span>
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 font-medium flex-wrap">
              <span>Tiền tệ: <strong className="text-slate-700 font-mono">VND</strong></span>
              <span className="text-slate-300">•</span>
              <span>Đơn hàng: <strong className="text-slate-700 font-mono">{order.code}</strong></span>
              <span className="text-slate-300">•</span>
              <span>Số lượng: <strong className="text-slate-700">{totalQuantity} món</strong> ({order.lines.length} dòng SKU)</span>
            </p>
          </div>

          {/* Cột phải: Giá tiền lớn */}
          <div className="text-right shrink-0">
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[#1657CB] tracking-tight">
              {formatMoney(order.totalAmount)}
            </div>
          </div>
        </div>
      </div>

      {/* 3 nút thao tác: kích thước bằng nhau và nhỏ gọn */}
      {isEditable && (
        <div className="space-y-2.5">
          <div className={cn("grid gap-2.5", onHold ? "grid-cols-3" : "grid-cols-2")}>
            <Button
              type="button"
              variant="outline"
              className="w-full h-9.5 px-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 rounded-xl"
              disabled={loading}
              onClick={onCancel}
            >
              <Ban className="size-3.5 mr-1.5 shrink-0" />
              <span className="truncate">Hủy giao dịch</span>
            </Button>

            {onHold && (
              <Button
                type="button"
                variant="outline"
                className="w-full h-9.5 px-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-300 rounded-xl shadow-2xs flex items-center justify-center"
                disabled={loading}
                onClick={onHold}
                title="Tạm lưu đơn này để thanh toán cho khách tiếp theo"
              >
                <Clock className="size-3.5 mr-1.5 shrink-0 text-amber-600" />
                <span className="truncate">Lưu nháp đơn</span>
              </Button>
            )}

            {!hasItems ? (
              <TooltipProvider delayDuration={100}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="w-full inline-block cursor-not-allowed">
                      <Button
                        type="button"
                        className="w-full h-9.5 px-2 bg-[#1657CB] text-white text-xs font-semibold rounded-xl shadow-xs flex items-center justify-center opacity-50 pointer-events-none cursor-not-allowed"
                        disabled
                      >
                        <ShoppingBag className="size-3.5 mr-1.5 shrink-0" />
                        <span className="truncate">Thanh toán đơn hàng</span>
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="bg-slate-900 text-white text-xs py-1.5 px-3 rounded-lg shadow-md font-medium">
                    Thêm sản phẩm vào đơn để bắt đầu thanh toán
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <Button
                type="button"
                className="w-full h-9.5 px-2 bg-[#1657CB] hover:bg-[#1249AF] text-white text-xs font-semibold rounded-xl shadow-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                disabled={loading}
                onClick={() => setCheckoutOpen(true)}
              >
                <ShoppingBag className="size-3.5 mr-1.5 shrink-0" />
                <span className="truncate">Thanh toán đơn hàng</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Khi đã thanh toán */}
      {isPaid && (
        <div className="space-y-3">
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-900">
              <CheckCircle2 className="size-4 text-emerald-600" /> Đã thanh toán thành công
            </div>
          </div>

          <div className="flex gap-2.5">
            <Button
              type="button"
              className="flex-1 h-10 text-xs font-semibold"
              onClick={() => onReceiptOpen?.("invoice")}
            >
              <FileText className="size-4 mr-2" /> Xem/In hóa đơn
            </Button>

            <Button
              type="button"
              variant="outline"
              className="flex-1 h-10 text-xs font-semibold text-slate-700 hover:bg-slate-100 border-slate-300"
              onClick={() => onReceiptOpen?.("receipt")}
            >
              <ReceiptText className="size-4 mr-2" /> Xem/In biên lai
            </Button>
          </div>
        </div>
      )}

      {/* Khi đã hủy */}
      {isCancelled && (
        <div className="space-y-3">
          <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
            <XCircle className="size-4 shrink-0 text-rose-600" />
            <span>Đơn hàng đã bị hủy. Mã RFID và số tồn kho được giữ nguyên.</span>
          </div>

          {onNewOrder && (
            <Button
              type="button"
              variant="outline"
              className="w-full h-10 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              onClick={onNewOrder}
            >
              <RefreshCw className="size-4 mr-2" /> Tạo giao dịch mới
            </Button>
          )}
        </div>
      )}

      {/* Lịch sử lần thử thanh toán */}
      {order.payments.length > 0 && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <span className="text-xs font-semibold text-slate-700">Lịch sử quẹt thẻ / quét mã ({order.payments.length}):</span>
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {order.payments.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold uppercase text-slate-700">
                    {p.method === "qr" ? "QR" : "Thẻ"}
                  </span>
                  <span className="font-mono text-slate-600">{formatMoney(p.amount)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {p.status === "success" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      <CheckCircle2 className="size-3" /> Thành công
                    </span>
                  ) : p.status === "failed" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200" title={p.failureReason ?? "Từ chối"}>
                      <XCircle className="size-3" /> Từ chối
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      <Clock className="size-3" /> Chờ xử lý
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );

  return (
    <>
      {embedded ? (
        <div className="border-t border-slate-200/80 p-4 space-y-4 bg-slate-50/40">
          {body}
        </div>
      ) : (
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Thanh toán</span>
              <span className="font-mono text-xs font-normal text-muted-foreground">({order.code})</span>
            </div>
          }
          action={<StatusBadge status={STATUS_LABELS[order.status] || order.status} />}
        >
          <div className="p-4 space-y-4">
            {body}
          </div>
        </Panel>
      )}

      {/* Popup thanh toán */}
      <CheckoutDialog
        open={checkoutOpen}
        order={order}
        loading={loading}
        onClose={() => setCheckoutOpen(false)}
        onStartPayment={onStartPayment}
        onSimulate={onSimulate}
        onCheckEpayPayment={onCheckEpayPayment}
        onReceiptOpen={onReceiptOpen}
        onNewOrder={onNewOrder}
      />
    </>
  );
}
