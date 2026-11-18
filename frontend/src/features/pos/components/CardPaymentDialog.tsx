import { useState } from "react";
import { CreditCard, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CardPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  attemptId: string;
  orderCode: string;
  amount: number;
  onSimulate: (attemptId: string, success: boolean, reason?: string) => Promise<unknown>;
}

export function CardPaymentDialog({
  open,
  onClose,
  attemptId,
  orderCode,
  amount,
  onSimulate,
}: CardPaymentDialogProps) {
  const [cardNumber, setCardNumber] = useState("");
  const [processing, setProcessing] = useState(false);

  const formatMoney = (val: number) =>
    new Intl.NumberFormat("vi-VN").format(val) + " ₫";

  const handleConfirm = async () => {
    const clean = cardNumber.replace(/\s+/g, "");
    setProcessing(true);
    try {
      if (clean.endsWith("0002") || clean === "4000000000000002") {
        await onSimulate(attemptId, false, "Thẻ bị từ chối (Lỗi số dư hoặc hạn mức giao dịch)");
      } else {
        await onSimulate(attemptId, true);
      }
      onClose();
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {/* Dialog chuẩn tone màu hệ thống SASCO: nền trắng, bo góc sm:rounded-2xl */}
      <DialogContent className="max-w-xl p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-lg">
        {/* Header chuẩn SASCO: Nền trắng với border-b thanh lịch */}
        <div className="flex items-center justify-between border-b border-slate-200/90 bg-slate-50/50 px-6 py-4.5 pr-12">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1657CB] border border-blue-100 shadow-xs">
              <CreditCard className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 whitespace-nowrap">
                Thanh toán thẻ ngân hàng (POS)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                <span>Mã đơn:</span>
                <span className="font-mono font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                  {orderCode}
                </span>
              </DialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-blue-50 text-[#1657CB] px-3 py-1.5 rounded-full text-xs font-medium border border-blue-200/70 shrink-0">
            <ShieldCheck className="size-3.5 text-[#1657CB]" />
            <span>EMV / Contactless</span>
          </div>
        </div>

        {/* Thân popup */}
        <div className="p-6 space-y-5 bg-white">
          {/* Mô phỏng thẻ thanh toán chuẩn tone Xanh Navy SASCO */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0c2a5c] via-[#1249AF] to-[#1657CB] p-6 text-white shadow-md border border-blue-900/30">
            {/* Hiệu ứng sóng ánh sáng nhẹ thương hiệu */}
            <div className="absolute -right-8 -bottom-8 size-48 rounded-full bg-sky-400/15 blur-2xl pointer-events-none" />

            <div className="flex items-center justify-between text-xs tracking-wider opacity-90">
              <span className="font-bold tracking-widest text-sky-200">SASCO DUTY FREE</span>
              <span className="font-mono text-[11px] bg-white/20 px-2.5 py-0.5 rounded text-white font-medium backdrop-blur-xs">
                VND
              </span>
            </div>

            {/* Chip EMV */}
            <div className="mt-4 flex items-center gap-3">
              <div className="size-9 rounded-md bg-gradient-to-tr from-amber-300 via-amber-200 to-amber-400 border border-amber-400/80 shadow-xs" />
              <div className="text-[11px] text-sky-200 font-mono tracking-widest opacity-85">
                ●))) CONTACTLESS
              </div>
            </div>

            {/* Dãy số thẻ hiển thị trực quan */}
            <div className="mt-5 font-mono text-xl tracking-widest text-center text-white py-1 font-semibold">
              {cardNumber || "•••• •••• •••• ••••"}
            </div>

            {/* Số tiền thanh toán */}
            <div className="mt-3 flex items-center justify-between pt-3 border-t border-white/20 text-xs">
              <span className="text-sky-200 uppercase tracking-wider font-medium">Số tiền thanh toán:</span>
              <span className="font-bold text-lg font-mono text-white">
                {formatMoney(amount)}
              </span>
            </div>
          </div>

          {/* Ô nhập số thẻ */}
          <div className="space-y-1.5">
            <Label htmlFor="card-number-input" className="text-xs text-slate-700 font-medium">
              Số thẻ thanh toán (quẹt từ đầu đọc EDC hoặc nhập tay):
            </Label>
            <Input
              id="card-number-input"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              className="font-mono text-sm h-10 tracking-wider"
              placeholder="VD: 4111 1111 1111 1111"
              autoFocus
            />
          </div>
        </div>

        {/* Footer actions: Nút Hủy có khung viền rõ ràng, nút Xác nhận màu chuẩn xanh SASCO #1657CB */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={processing}
            className="text-xs font-medium h-9 px-4 border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-xs"
          >
            Hủy
          </Button>

          <Button
            type="button"
            size="sm"
            className="text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white shadow-sm font-semibold px-5 h-9"
            disabled={processing || !cardNumber.trim()}
            onClick={handleConfirm}
          >
            <CreditCard className="size-3.5 mr-1.5" />
            {processing ? "Đang xử lý..." : "Xác nhận quẹt thẻ"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
