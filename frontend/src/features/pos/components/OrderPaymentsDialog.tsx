import { useState, useEffect } from "react";
import { CreditCard, QrCode, AlertCircle, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/StatusBadge";
import { api, PosPaymentMethod, PosPaymentStatus } from "@/lib/admin-api";
import type { OrderItemRow } from "../PosOrdersPage";

export interface PaymentItemRow {
  id: string;
  orderId: string;
  orderCode: string;
  warehouseId: string;
  warehouseName: string;
  method: string;
  amount: number;
  status: string;
  referenceCode: string | null;
  failureReason: string | null;
  attemptedAt: string;
  cashierName: string;
}

const METHOD_LABELS: Record<string, { label: string; icon: typeof CreditCard }> = {
  [PosPaymentMethod.Qr]: { label: "QR Ví điện tử", icon: QrCode },
  [PosPaymentMethod.Card]: { label: "Thẻ ngân hàng", icon: CreditCard },
};

const STATUS_LABELS: Record<string, string> = {
  [PosPaymentStatus.Success]: "Thành công",
  [PosPaymentStatus.Failed]: "Bị từ chối",
  [PosPaymentStatus.Cancelled]: "Đã hủy",
  [PosPaymentStatus.Pending]: "Đang xử lý",
};

interface OrderPaymentsDialogProps {
  order: OrderItemRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrderPaymentsDialog({ order, open, onOpenChange }: OrderPaymentsDialogProps) {
  const [loading, setLoading] = useState(false);
  const [payments, setPayments] = useState<PaymentItemRow[]>([]);

  useEffect(() => {
    if (!open || !order) {
      setPayments([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api<{ items: PaymentItemRow[]; total: number }>(`/pos/payments?orderId=${order.id}&pageSize=50`)
      .then((res) => {
        if (!cancelled) {
          setPayments(res.items);
        }
      })
      .catch((err) => {
        console.error("Failed to load payments for order", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, order?.id]);

  const formatMoney = (val: number) => new Intl.NumberFormat("vi-VN").format(val) + " ₫";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl border border-slate-200 shadow-xl outline-none focus:outline-none focus-visible:outline-none">
        <DialogHeader className="shrink-0 px-6 pt-5 pb-4 pr-12 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
              <CreditCard className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Nhật ký thanh toán đơn hàng
              </DialogTitle>
              {order && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Mã đơn: <span className="font-mono font-medium text-primary">{order.code}</span>
                  {" · "}
                  Khách hàng: <span className="font-medium text-slate-800">{order.passengerName || "Khách vãng lai"}</span>
                  {order.passportNumber ? ` (HC: ${order.passportNumber})` : ""}
                  {" · "}
                  Cửa hàng: <span className="text-slate-800">{order.warehouseName}</span>
                </p>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
              <RefreshCw className="size-4 animate-spin text-primary" />
              <span>Đang tải nhật ký giao dịch thanh toán...</span>
            </div>
          ) : payments.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <AlertCircle className="size-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-700">Chưa có thanh toán</p>
              <p className="text-xs text-muted-foreground mt-1">
                Đơn hàng này chưa phát sinh thanh toán nào tại quầy POS.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm border-collapse min-w-[850px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Thời gian</th>
                    <th className="py-2.5 px-3">Mã đơn hàng</th>
                    <th className="py-2.5 px-3">Cửa hàng</th>
                    <th className="py-2.5 px-3">Phương thức</th>
                    <th className="py-2.5 px-3 text-right">Số tiền</th>
                    <th className="py-2.5 px-3 text-center">Trạng thái</th>
                    <th className="py-2.5 px-3">Mã tham chiếu</th>
                    <th className="py-2.5 px-3">Ghi chú lỗi</th>
                    <th className="py-2.5 px-3">Thu ngân</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {payments.map((p) => {
                    const methodInfo = METHOD_LABELS[p.method] ?? { label: p.method, icon: CreditCard };
                    const MethodIcon = methodInfo.icon;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">
                          {new Date(p.attemptedAt).toLocaleString("vi-VN", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-medium text-primary whitespace-nowrap">
                          {p.orderCode}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {p.warehouseName}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <MethodIcon className="size-3.5 text-slate-500 shrink-0" />
                            <span className="font-medium text-slate-700">{methodInfo.label}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                          {formatMoney(p.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <StatusBadge status={STATUS_LABELS[p.status] ?? p.status} />
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {p.referenceCode ? (
                            <span className="font-mono text-[11px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
                              {p.referenceCode}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-[200px] truncate">
                          {p.failureReason ? (
                            <span className="text-destructive font-medium" title={p.failureReason}>
                              {p.failureReason}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {p.cashierName}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 px-6 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center sm:justify-between">
          <div className="text-xs text-muted-foreground">
            Tổng cộng: <strong className="text-slate-800">{payments.length}</strong> lần thử thanh toán
          </div>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
