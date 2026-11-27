import { useState, useEffect, useRef, useCallback } from "react";
import { CreditCard, ShieldCheck, Clock, AlertCircle, Wifi, ArrowRightLeft, Radio, CheckCircle2 } from "lucide-react";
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
  const clickTimeoutRef = useRef<number | null>(null);

  // Dọn dẹp timeout click
  useEffect(() => {
    return () => {
      if (clickTimeoutRef.current) {
        window.clearTimeout(clickTimeoutRef.current);
      }
    };
  }, []);

  const handleTitleClick = () => {
    if (clickTimeoutRef.current) {
      window.clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
    }
    clickTimeoutRef.current = window.setTimeout(() => {
      setCardNumber("4111 1111 1111 1111");
      clickTimeoutRef.current = null;
    }, 250);
  };

  const handleTitleDoubleClick = () => {
    if (clickTimeoutRef.current) {
      window.clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
    }
    setCardNumber("4111 1111 1111 0002");
  };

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
      {/* Dialog chuẩn tone màu hệ thống SASCO: rộng rãi 640px, thoáng đãng */}
      <DialogContent className="max-w-[640px] p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-xl">
        {/* Header chuẩn SASCO: Nền trắng với border-b thanh lịch, khoảng cách giữa 2 bên rộng rãi */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-7 py-4.5 pr-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-xs shrink-0">
              <CreditCard className="size-5" />
            </span>
            <div>
              <DialogTitle
                className="text-base font-bold text-slate-900 cursor-pointer select-none hover:text-emerald-700 transition-colors"
                title="Click: điền số thẻ thành công | Double-click: điền số thẻ thất bại"
                onClick={handleTitleClick}
                onDoubleClick={handleTitleDoubleClick}
              >
                Thanh toán thẻ ngân hàng
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                <span>Mã đơn:</span>
                <span className="font-mono font-semibold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-xs">
                  {orderCode}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-100/90 px-2 py-0.5 rounded border border-slate-200" title="Chuẩn thẻ Chip EMV & Đầu đọc / Máy quẹt thẻ EDC">
                  <ShieldCheck className="size-3 text-slate-500" /> Chuẩn EMV / EDC
                </span>
              </DialogDescription>
            </div>
          </div>

          <div className="shrink-0">
            {/* Badge đếm ngược thời gian duy nhất ở góc phải, giữ khoảng cách thoáng đãng */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap transition-colors ${isWarningTime
                  ? "bg-rose-50 text-rose-700 border-rose-200 animate-pulse"
                  : "bg-blue-50 text-[#1657CB] border-blue-200/70"
                }`}
            >
              <Clock className="size-3.5 shrink-0" />
              <span>
                Hiệu lực: <strong>{formatTimer(timeLeft)}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Thân popup với lề 2 bên rộng rãi */}
        <div className="p-7 space-y-5 bg-white">
          {/* Cảnh báo khi sắp hết giờ */}
          {isWarningTime && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertCircle className="size-4 shrink-0 text-amber-600" />
              <span>Giao dịch sắp hết thời gian chờ quẹt thẻ. Vui lòng quẹt thẻ trên máy EDC ngay.</span>
            </div>
          )}

          {/* Khối trạng thái máy POS Terminal & Số tiền cần thanh toán */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
            {/* Header trạng thái thiết bị EDC */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="relative flex size-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full size-3 bg-emerald-500"></span>
                </span>
                <span className="text-xs font-semibold text-slate-800">
                  Đầu đọc thẻ EDC (POS Terminal) đang chờ
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
                EDC • Cổng quầy thu ngân
              </span>
            </div>

            {/* Số tiền cần thanh toán */}
            <div className="text-center py-2 space-y-1 bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
              <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Số tiền cần thanh toán
              </span>
              <div className="text-3xl font-extrabold font-mono text-emerald-700 tracking-tight">
                {formatMoney(amount)}
              </div>
              <p className="text-xs text-slate-500">
                Khách cắm, chạm hoặc quẹt thẻ trên thiết bị EDC để thanh toán
              </p>
            </div>

            {/* 3 phương thức thanh toán hỗ trợ trên máy EDC */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-slate-200 text-center shadow-2xs hover:border-blue-300 transition-colors">
                <div className="size-9 rounded-lg bg-blue-50 text-[#1657CB] flex items-center justify-center mb-1.5">
                  <Wifi className="size-4.5 -rotate-90" />
                </div>
                <span className="text-xs font-semibold text-slate-800">Chạm thẻ</span>
                <span className="text-[10px] text-slate-500">Contactless / Apple Pay</span>
              </div>

              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-slate-200 text-center shadow-2xs hover:border-emerald-300 transition-colors">
                <div className="size-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mb-1.5">
                  <CreditCard className="size-4.5" />
                </div>
                <span className="text-xs font-semibold text-slate-800">Cắm thẻ Chip</span>
                <span className="text-[10px] text-slate-500">Chuẩn EMV bảo mật</span>
              </div>

              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-slate-200 text-center shadow-2xs hover:border-amber-300 transition-colors">
                <div className="size-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mb-1.5">
                  <ArrowRightLeft className="size-4.5" />
                </div>
                <span className="text-xs font-semibold text-slate-800">Quẹt thẻ từ</span>
                <span className="text-[10px] text-slate-500">Dải từ tính (Magnetic)</span>
              </div>
            </div>
          </div>

          {/* Dải các tổ chức thẻ chấp nhận */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
            <span className="font-medium text-slate-500 text-[11px]">Chấp nhận tất cả thẻ:</span>
            <div className="flex items-center gap-1.5 font-semibold text-[11px]">
              <span className="px-2 py-0.5 bg-white rounded border border-slate-200 text-blue-700">Visa</span>
              <span className="px-2 py-0.5 bg-white rounded border border-slate-200 text-amber-600">Mastercard</span>
              <span className="px-2 py-0.5 bg-white rounded border border-slate-200 text-emerald-700">JCB</span>
              <span className="px-2 py-0.5 bg-white rounded border border-slate-200 text-indigo-700">Napas</span>
            </div>
          </div>

          {/* Ô nhập số thẻ */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="card-number-input" className="text-xs text-slate-700 font-medium">
                Số thẻ thanh toán (quẹt từ đầu đọc EDC hoặc nhập tay): <span className="text-destructive font-bold">*</span>
              </Label>
              {cardNumber && (
                <span className="text-[11px] font-mono font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                  <CheckCircle2 className="size-3" /> Đã nhận thẻ
                </span>
              )}
            </div>
            <Input
              id="card-number-input"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              className="font-mono text-sm h-10 tracking-wider"
              placeholder="VD: 4111 1111 1111 1111 (đuôi 0002 để giả lập từ chối)"
              autoFocus
              disabled={processing}
            />
            <p className="text-[11px] text-slate-500">
              * Dữ liệu thẻ sẽ được nhận diện tự động khi khách quẹt thẻ trên máy EDC.
            </p>
          </div>
        </div>

        {/* Footer actions: Nút Hủy có khung viền rõ ràng, nút Xác nhận màu chuẩn xanh SASCO #1657CB */}
        <div className="px-7 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-end gap-3">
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
            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-semibold px-5 h-9"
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
