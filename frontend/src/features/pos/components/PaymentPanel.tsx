import { useState } from "react";
import { CreditCard, QrCode, FileText, Ban, CheckCircle2, XCircle, Clock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { QrPaymentDialog } from "./QrPaymentDialog";
import { CardPaymentDialog } from "./CardPaymentDialog";
import { PosOrderStatus, type SalesOrderView } from "@/lib/admin-api";

interface PaymentPanelProps {
  order: SalesOrderView | null;
  loading: boolean;
  onStartPayment: (method: "qr" | "card") => Promise<{ attemptId: string; amount: number; method: string; qrData?: string; paymentUrl?: string; expiresAt?: string } | null>;
  onSimulate: (attemptId: string, success: boolean, reason?: string) => Promise<unknown>;
  onCheckEpayPayment: (attemptId: string) => Promise<unknown>;
  onCancel: () => Promise<unknown>;
  onReceiptOpen: () => void;
  onNewOrder?: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  [PosOrderStatus.Draft]: "Đang tạo đơn",
  [PosOrderStatus.PendingPayment]: "Chờ thanh toán",
  [PosOrderStatus.Paid]: "Đã thanh toán",
  [PosOrderStatus.Cancelled]: "Đã hủy",
};

export function PaymentPanel({
  order,
  loading,
  onStartPayment,
  onSimulate,
  onCheckEpayPayment,
  onCancel,
  onReceiptOpen,
  onNewOrder,
}: PaymentPanelProps) {
  const [activeDialog, setActiveDialog] = useState<"qr" | "card" | null>(null);
  const [attemptData, setAttemptData] = useState<{ attemptId: string; amount: number; method: string; qrData?: string; paymentUrl?: string; expiresAt?: string } | null>(null);

  const formatMoney = (val: number) =>
    new Intl.NumberFormat("vi-VN").format(val) + " ₫";

  const handleStartPayment = async (method: "qr" | "card") => {
    const res = await onStartPayment(method);
    if (res) {
      setAttemptData(res);
      setActiveDialog(method);
    }
  };

  if (!order) {
    return (
      <Panel title="Thanh toán đơn hàng">
        <div className="p-8 flex flex-col items-center justify-center text-center space-y-3">
          <div className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            <CreditCard className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Chờ mở giao dịch</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              Hãy tiếp nhận hành khách và thêm sản phẩm vào đơn hàng để mở các tùy chọn thanh toán (QR / Thẻ).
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

  return (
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
        {/* Hộp tổng tiền */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1">
          <span className="text-xs font-medium text-slate-600">Tổng tiền thanh toán</span>
          <div className="text-2xl font-bold font-mono text-primary">
            {formatMoney(order.totalAmount)}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {order.lines.length} dòng sản phẩm · Tiền tệ: VND
          </p>
        </div>

        {/* Nút hành động thanh toán */}
        {isEditable && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-slate-700">Chọn phương thức thanh toán:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                className="h-10 bg-[#1657CB] hover:bg-[#1249AF] text-white flex items-center justify-center text-xs font-semibold gap-2 shadow-sm transition-all rounded-xl"
                disabled={loading || !hasItems}
                onClick={() => handleStartPayment("qr")}
              >
                <QrCode className="size-4" />
                <span>Ví điện tử (QR)</span>
              </Button>

              <Button
                type="button"
                className="h-10 bg-[#1657CB] hover:bg-[#1249AF] text-white flex items-center justify-center text-xs font-semibold gap-2 shadow-sm transition-all rounded-xl"
                disabled={loading || !hasItems}
                onClick={() => handleStartPayment("card")}
              >
                <CreditCard className="size-4" />
                <span>Thẻ ngân hàng</span>
              </Button>
            </div>

            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full text-xs text-destructive hover:bg-destructive/10 border-destructive/30"
                disabled={loading}
                onClick={onCancel}
              >
                <Ban className="size-3.5 mr-1.5" /> Hủy giao dịch này
              </Button>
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
              <p className="text-[11px] text-emerald-800">
                Tất cả mã RFID trong đơn đã được chuyển sang trạng thái <strong>Đã bán (sold)</strong> và tồn kho đã được trừ.
              </p>
            </div>

            <Button
              type="button"
              className="w-full h-10 text-xs font-semibold"
              onClick={onReceiptOpen}
            >
              <FileText className="size-4 mr-2" /> Xem / In biên lai bán hàng
            </Button>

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
      </div>

      {/* Dialogs */}
      {activeDialog === "qr" && attemptData && (
        <QrPaymentDialog
          open
          onClose={() => setActiveDialog(null)}
          attemptId={attemptData.attemptId}
          orderCode={order.code}
          amount={attemptData.amount}
          qrData={attemptData.qrData}
          paymentUrl={attemptData.paymentUrl}
          expiresAt={attemptData.expiresAt}
          onCheckStatus={onCheckEpayPayment}
        />
      )}

      {activeDialog === "card" && attemptData && (
        <CardPaymentDialog
          open
          onClose={() => setActiveDialog(null)}
          attemptId={attemptData.attemptId}
          orderCode={order.code}
          amount={attemptData.amount}
          onSimulate={onSimulate}
        />
      )}
    </Panel>
  );
}
