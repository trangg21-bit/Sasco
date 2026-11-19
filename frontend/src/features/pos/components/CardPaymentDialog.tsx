import { useState, useEffect, useRef, useCallback } from "react";
import { CreditCard, ShieldCheck, Clock, AlertCircle } from "lucide-react";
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
  const [timeLeft, setTimeLeft] = useState(90);
  const settledRef = useRef(false);

  const formatMoney = (val: number) =>
    new Intl.NumberFormat("vi-VN").format(val) + " ₫";

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleResolve = useCallback(
    async (success: boolean, reason?: string) => {
      if (settledRef.current) return;
      settledRef.current = true;
      setProcessing(true);
      try {
        await onSimulate(attemptId, success, reason);
      } finally {
        setProcessing(false);
        onClose();
      }
    },
    [attemptId, onSimulate, onClose]
  );

  // Đếm ngược thời gian quẹt thẻ (mặc định 90 giây)
  useEffect(() => {
    if (!open) return;
    settledRef.current = false;
    setTimeLeft(90);

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleResolve(false, "Quá thời gian quẹt thẻ (Timeout)");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [open, handleResolve]);

  const handleConfirm = async () => {
    const clean = cardNumber.replace(/\s+/g, "");
    if (clean.endsWith("0002") || clean === "4000000000000002") {
      await handleResolve(false, "Thẻ bị từ chối (Lỗi số dư hoặc hạn mức giao dịch)");
    } else {
      await handleResolve(true);
    }
  };

  const handleCancel = async () => {
    await handleResolve(false, "Thu ngân hủy giao dịch quẹt thẻ");
  };

  const isWarningTime = timeLeft <= 20;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleCancel()}>
      {/* Dialog chuẩn tone màu hệ thống SASCO: nền trắng, bo góc sm:rounded-2xl */}
      <DialogContent className="max-w-xl p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-xl">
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

          <div className="flex items-center gap-2">
            {/* Badge đếm ngược thời gian */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-medium border transition-colors ${
                isWarningTime
                  ? "bg-rose-50 text-rose-700 border-rose-200 animate-pulse"
                  : "bg-blue-50 text-[#1657CB] border-blue-200/70"
              }`}
            >
              <Clock className="size-3.5 shrink-0" />
              <span>
                Hiệu lực: <strong>{formatTimer(timeLeft)}</strong>
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 bg-slate-100 text-slate-600 px-3 py-1.5 rounded-full text-xs font-medium border border-slate-200 shrink-0">
              <ShieldCheck className="size-3.5 text-slate-500" />
              <span>EMV / EDC</span>
            </div>
          </div>
        </div>

        {/* Thân popup */}
        <div className="p-6 space-y-5 bg-white">
          {/* Cảnh báo khi sắp hết giờ */}
          {isWarningTime && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertCircle className="size-4 shrink-0 text-amber-600" />
              <span>Giao dịch sắp hết thời gian chờ quẹt thẻ. Vui lòng quẹt thẻ trên máy EDC ngay.</span>
            </div>
          )}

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
              Số thẻ thanh toán (quẹt từ đầu đọc EDC hoặc nhập tay): <span className="text-destructive font-bold">*</span>
            </Label>
            <Input
              id="card-number-input"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              className="font-mono text-sm h-10 tracking-wider"
              placeholder="VD: 4111 1111 1111 1111 (đuôi 0002 để giả lập từ chối)"
              autoFocus
              disabled={processing}
            />
          </div>
        </div>

        {/* Footer actions: Nút Hủy có khung viền rõ ràng, nút Xác nhận màu chuẩn xanh SASCO #1657CB */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCancel}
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
