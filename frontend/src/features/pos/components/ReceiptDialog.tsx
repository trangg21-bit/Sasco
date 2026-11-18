import { Printer, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { SalesOrderView } from "@/lib/admin-api";

interface ReceiptDialogProps {
  open: boolean;
  onClose: () => void;
  order: SalesOrderView;
}

export function ReceiptDialog({ open, onClose, order }: ReceiptDialogProps) {
  const formatMoney = (val: number) =>
    new Intl.NumberFormat("vi-VN").format(val) + " ₫";

  const successPayment = order.payments.find((p) => p.status === "success");

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between border-b pb-2.5 pr-8">
            <div className="flex items-center gap-2.5">
              <DialogTitle className="text-base font-bold text-slate-900">
                Biên lai bán hàng miễn thuế
              </DialogTitle>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="size-3.5" /> Giao dịch hợp lệ
              </span>
            </div>
          </div>
        </DialogHeader>

        {/* Printable receipt content */}
        <div id="pos-receipt-print" className="bg-white p-4 rounded-lg border border-slate-200 text-xs font-sans space-y-4">
          {/* Header */}
          <div className="text-center space-y-1 border-b border-dashed border-slate-300 pb-3">
            <h1 className="text-base font-bold tracking-wide text-slate-900">CÔNG TY CỔ PHẦN DỊCH VỤ HÀNG KHÔNG SÂN BAY TÂN SƠN NHẤT</h1>
            <p className="font-semibold text-slate-700">SASCO DUTY FREE SHOP</p>
            <p className="text-[11px] text-slate-500">Cửa hàng: {order.warehouseName}</p>
            <p className="text-sm font-bold text-slate-800 pt-1">HÓA ĐƠN BÁN HÀNG KIÊM BIÊN LAI</p>
          </div>

          {/* Metadata */}
          <div className="grid grid-cols-2 gap-2 text-[11px] border-b border-dashed border-slate-300 pb-3">
            <div>
              <span className="text-slate-500">Mã đơn: </span>
              <strong className="font-mono text-slate-900">{order.code}</strong>
            </div>
            <div>
              <span className="text-slate-500">Thời gian: </span>
              <span>{order.paidAt ? new Date(order.paidAt).toLocaleString("vi-VN") : new Date().toLocaleString("vi-VN")}</span>
            </div>
            <div>
              <span className="text-slate-500">Thu ngân: </span>
              <span>{order.cashierName}</span>
            </div>
            <div>
              <span className="text-slate-500">Hành khách: </span>
              <strong className="text-slate-900">{order.passengerName || "Khách lẻ"}</strong>
            </div>
            <div>
              <span className="text-slate-500">Số hộ chiếu: </span>
              <span className="font-mono">{order.passportNumber || "N/A"}</span>
            </div>
            <div>
              <span className="text-slate-500">Chuyến bay: </span>
              <strong className="font-mono">{order.flightNumber || "N/A"}</strong> ({order.flightDestination || "Quốc tế"})
            </div>
            <div>
              <span className="text-slate-500">Loại khách: </span>
              <span className="capitalize">{order.passengerType || "Xuất cảnh"}</span>
            </div>
            <div>
              <span className="text-slate-500">Phương thức: </span>
              <strong className="uppercase">{successPayment?.method === "qr" ? "Ví điện tử (QR)" : "Thẻ ngân hàng (POS)"}</strong>
            </div>
          </div>

          {/* Items Table */}
          <div className="space-y-2">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-slate-300 font-bold text-slate-700">
                  <th className="py-1">Tên mặt hàng</th>
                  <th className="py-1 text-center">SL</th>
                  <th className="py-1 text-right">Đơn giá</th>
                  <th className="py-1 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-1.5 pr-2">
                      <div className="font-medium text-slate-800">{l.skuName}</div>
                      <div className="text-[10px] font-mono text-slate-500">{l.skuCode}</div>
                    </td>
                    <td className="py-1.5 text-center font-mono">{l.quantity}</td>
                    <td className="py-1.5 text-right font-mono text-slate-600">{formatMoney(l.unitPrice)}</td>
                    <td className="py-1.5 text-right font-mono font-bold text-slate-900">{formatMoney(l.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="border-t border-dashed border-slate-300 pt-3 space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600">Tổng cộng (VND):</span>
              <span className="text-base font-bold text-slate-900 font-mono">{formatMoney(order.totalAmount)}</span>
            </div>
            {successPayment?.referenceCode && (
              <div className="flex justify-between items-center text-[11px] text-slate-500">
                <span>Mã giao dịch POS:</span>
                <span className="font-mono">{successPayment.referenceCode}</span>
              </div>
            )}
          </div>

          {/* Footer message */}
          <div className="border-t border-slate-200 pt-3 text-center text-[10px] text-slate-500 space-y-1">
            <p>Hàng miễn thuế chỉ được sử dụng hoặc mang ra khỏi lãnh thổ Việt Nam theo quy định.</p>
            <p className="font-semibold text-slate-700">Xin cảm ơn Quý khách & Chúc Quý khách chuyến bay tốt đẹp!</p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="ghost" onClick={onClose} className="text-xs">
            Đóng
          </Button>
          <Button type="button" onClick={handlePrint} className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white">
            <Printer className="size-3.5 mr-1.5" /> In biên lai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

