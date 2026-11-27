import { useState, useCallback, useEffect, useRef } from "react";
import {
  QrCode,
  CreditCard,
  CheckCircle2,
  ArrowLeft,
  Loader2,
  Smartphone,
  Wifi,
  ArrowRightLeft,
  ShieldCheck,
  Clock,
  AlertCircle,
  CheckCircle,
  ExternalLink,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import QRCode from "qrcode";
import { type SalesOrderView } from "@/lib/admin-api";

type CheckoutStep =
  | "select"       // Chọn phương thức thanh toán
  | "qr-waiting"   // Chờ QR (ảnh 2)
  | "processing"   // Đang xử lý (ảnh 3)
  | "success"      // Thành công (ảnh 4)
  | "card-waiting" // Chờ quẹt thẻ
  | "card-confirm" // Xác nhận thẻ

interface CheckoutDialogProps {
  open: boolean;
  order: SalesOrderView;
  loading: boolean;
  onClose: () => void;
  onStartPayment: (method: "qr" | "card") => Promise<{
    attemptId: string;
    amount: number;
    method: string;
    qrData?: string;
    paymentUrl?: string;
    expiresAt?: string;
  } | null>;
  onSimulate: (attemptId: string, success: boolean, reason?: string) => Promise<unknown>;
  onCheckEpayPayment: (attemptId: string, silent?: boolean) => Promise<unknown>;
  onReceiptOpen: (mode?: "invoice" | "receipt") => void;
  onNewOrder?: (() => void) | undefined;
}

const SascoLogo = () => (
  <div className="flex items-center gap-1.5">
    <div className="size-8 rounded-lg bg-[#1657CB] flex items-center justify-center shadow-sm">
      <span className="text-white font-black text-[11px] leading-none tracking-tight">SAS</span>
    </div>
    <span className="font-black text-sm text-[#1657CB] tracking-tight leading-none">SASCO</span>
  </div>
);

const formatMoney = (val: number) =>
  new Intl.NumberFormat("vi-VN").format(val) + " ₫";

export function CheckoutDialog({
  open,
  order,
  loading,
  onClose,
  onStartPayment,
  onSimulate,
  onCheckEpayPayment,
  onReceiptOpen,
  onNewOrder,
}: CheckoutDialogProps) {
  const [step, setStep] = useState<CheckoutStep>("select");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [attemptAmount, setAttemptAmount] = useState(0);
  const [expiresAt, setExpiresAt] = useState<string | undefined>(undefined);
  const [qrData, setQrData] = useState<string | undefined>(undefined);
  const [paymentUrl, setPaymentUrl] = useState<string | undefined>(undefined);
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [cardNumber, setCardNumber] = useState("");
  const [cardError, setCardError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [timeLeft, setTimeLeft] = useState(90);
  const settledRef = useRef(false);
  const attemptFailedRef = useRef(false);
  const clickTimeoutRef = useRef<number | null>(null);

  // Reset khi dialog mở
  useEffect(() => {
    if (open) {
      setStep("select");
      setAttemptId(null);
      setExpiresAt(undefined);
      setQrData(undefined);
      setPaymentUrl(undefined);
      setQrImage(null);
      setCardNumber("");
      setCardError(null);
      setWorking(false);
      settledRef.current = false;
      attemptFailedRef.current = false;
    }
  }, [open]);

  // QR countdown
  useEffect(() => {
    if (!open || !expiresAt || step !== "qr-waiting") return;
    const update = () =>
      setSecondsLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [open, expiresAt, step]);

  // Auto-poll QR payment status
  const checkStatus = useCallback(
    async (silent = false) => {
      if (!attemptId) return;
      try {
        const result = (await onCheckEpayPayment(attemptId, silent)) as { status?: string } | null;
        if (result?.status === "paid") {
          setStep("processing");
          setTimeout(() => setStep("success"), 1200);
        }
      } catch {
        // silent
      }
    },
    [attemptId, onCheckEpayPayment],
  );

  useEffect(() => {
    if (!open || step !== "qr-waiting") return;
    const timer = window.setInterval(() => void checkStatus(true), 7000);
    return () => window.clearInterval(timer);
  }, [open, step, checkStatus]);

  // Generate QR image
  useEffect(() => {
    if (!qrData || qrData.startsWith("data:image/")) {
      setQrImage(qrData?.startsWith("data:image/") ? qrData : null);
      return;
    }
    let active = true;
    QRCode.toDataURL(qrData, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 240,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(null); });
    return () => { active = false; };
  }, [qrData]);

  // Card countdown
  useEffect(() => {
    if (!open || step !== "card-waiting") return;
    settledRef.current = false;
    setTimeLeft(90);
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          void handleCardResolve(false, "Quá thời gian quẹt thẻ (Timeout)");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  const handleStartQr = async () => {
    setWorking(true);
    try {
      const res = await onStartPayment("qr");
      if (!res) return;
      setAttemptId(res.attemptId);
      setAttemptAmount(res.amount);
      setExpiresAt(res.expiresAt);
      setQrData(res.qrData?.trim() || undefined);
      setPaymentUrl(res.paymentUrl?.trim() || undefined);
      setStep("qr-waiting");
    } finally {
      setWorking(false);
    }
  };

  const handleStartCard = async () => {
    setWorking(true);
    setCardError(null);
    attemptFailedRef.current = false;
    try {
      const res = await onStartPayment("card");
      if (!res) return;
      setAttemptId(res.attemptId);
      setAttemptAmount(res.amount);
      setStep("card-waiting");
    } finally {
      setWorking(false);
    }
  };

  const handleCardResolve = useCallback(
    async (success: boolean, reason?: string, stayOnCardScreen = false) => {
      if (settledRef.current || !attemptId) return;
      settledRef.current = true;
      setWorking(true);
      try {
        let activeAttemptId = attemptId;
        if (attemptFailedRef.current) {
          if (!success && !stayOnCardScreen) {
            setStep("select");
            return;
          }
          const restarted = await onStartPayment("card");
          if (!restarted) {
            settledRef.current = false;
            return;
          }
          activeAttemptId = restarted.attemptId;
          setAttemptId(restarted.attemptId);
          setAttemptAmount(restarted.amount);
          attemptFailedRef.current = false;
        }
        const simulation = await onSimulate(activeAttemptId, success, reason);
        if (success && !simulation) throw new Error("Backend chưa xác nhận ghi nhận thanh toán.");
        if (success) {
          setCardError(null);
          setStep("processing");
          setTimeout(() => setStep("success"), 1200);
        } else if (stayOnCardScreen) {
          attemptFailedRef.current = true;
          settledRef.current = false;
          setCardError(reason ?? "Thanh toán thẻ không thành công.");
        } else {
          setStep("select");
        }
      } catch (error) {
        settledRef.current = false;
        setCardError(error instanceof Error ? error.message : "Không thể xác nhận thanh toán với hệ thống.");
      } finally {
        setWorking(false);
      }
    },
    [attemptId, onSimulate, onStartPayment],
  );

  const handleCardConfirm = async () => {
    setCardError(null);
    const clean = cardNumber.replace(/\s+/g, "");
    if (clean.endsWith("0002") || clean === "4000000000000002") {
      await handleCardResolve(false, "Thẻ bị từ chối (Lỗi số dư hoặc hạn mức giao dịch)", true);
    } else {
      await handleCardResolve(true);
    }
  };

  const handleTitleClick = () => {
    if (clickTimeoutRef.current) window.clearTimeout(clickTimeoutRef.current);
    clickTimeoutRef.current = window.setTimeout(() => {
      setCardError(null);
      setCardNumber("4111 1111 1111 1111");
    }, 250);
  };
  const handleTitleDoubleClick = () => {
    if (clickTimeoutRef.current) window.clearTimeout(clickTimeoutRef.current);
    setCardError(null);
    setCardNumber("4111 1111 1111 0002");
  };

  const timerText = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const isCardWarningTime = timeLeft <= 20;

  const handleClose = () => {
    if (step === "success") {
      onClose();
      return;
    }
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="w-[95vw] max-w-[760px] sm:max-w-[760px] max-h-[94vh] p-0 overflow-hidden sm:rounded-2xl border-0 shadow-2xl">
        {/* ─── BƯỚC 1: Chọn phương thức ─── */}
        {step === "select" && (
          <div className="bg-white flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <SascoLogo />
                <div className="w-px h-5 bg-slate-200" />
                <div>
                  <DialogTitle className="text-sm font-bold text-slate-900">Thanh toán đơn hàng</DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 mt-0.5">
                    <span className="font-mono font-semibold text-slate-700">{order.code}</span>
                  </DialogDescription>
                </div>
              </div>
            </div>

            {/* Tổng tiền */}
            <div className="bg-gradient-to-br from-[#1657CB]/5 to-blue-50 px-6 py-5 text-center space-y-1">
              <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Tổng tiền thanh toán</span>
              <div className="text-4xl font-black font-mono text-[#1657CB] tracking-tight">
                {formatMoney(order.totalAmount)}
              </div>
              <p className="text-xs text-slate-500">{order.lines.length} dòng sản phẩm · VND</p>
            </div>

            {/* Chọn phương thức */}
            <div className="px-6 py-5 space-y-3">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Chọn phương thức thanh toán</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void handleStartQr()}
                  disabled={working || loading || order.lines.length === 0}
                  className="group relative flex flex-col items-center gap-3 p-5 rounded-2xl border-2 border-[#1657CB]/30 bg-blue-50/60 hover:bg-blue-50 hover:border-[#1657CB] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {working && <Loader2 className="absolute top-3 right-3 size-3.5 animate-spin text-[#1657CB]" />}
                  <div className="size-14 rounded-2xl bg-[#1657CB] flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                    <QrCode className="size-7 text-white" />
                  </div>
                  <div className="text-center">
                    <div className="font-bold text-sm text-slate-900">Ví điện tử</div>
                    <div className="text-xs text-slate-500 mt-0.5">QR Pay / EPAY</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handleStartCard()}
                  disabled={working || loading || order.lines.length === 0}
                  className="group relative flex flex-col items-center gap-3 p-5 rounded-2xl border-2 border-emerald-300/50 bg-emerald-50/60 hover:bg-emerald-50 hover:border-emerald-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {working && <Loader2 className="absolute top-3 right-3 size-3.5 animate-spin text-emerald-600" />}
                  <div className="size-14 rounded-2xl bg-emerald-600 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                    <CreditCard className="size-7 text-white" />
                  </div>
                  <div className="text-center">
                    <div className="font-bold text-sm text-slate-900">Thẻ ngân hàng</div>
                    <div className="text-xs text-slate-500 mt-0.5">Chip / Contactless</div>
                  </div>
                </button>
              </div>

              {order.lines.length === 0 && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-center">
                  Vui lòng thêm sản phẩm vào đơn trước khi thanh toán.
                </p>
              )}
            </div>

            <div className="px-6 pb-5">
              <Button type="button" variant="outline" onClick={onClose} className="w-full text-xs">
                Quay lại
              </Button>
            </div>
          </div>
        )}

        {/* ─── BƯỚC 2: Chờ QR ─── */}
        {step === "qr-waiting" && (
          <div className="bg-[#dce8f7] flex flex-col max-h-[94vh]">
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-5 pb-3 pr-14">
              <SascoLogo />
              <div className="flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-xs font-mono text-[#1657CB] font-semibold">
                <Clock className="size-3.5" />
                {secondsLeft > 0 ? timerText : "Hết hạn"}
              </div>
            </div>

            {/* Title */}
            <div className="px-6 pb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <DialogTitle className="text-lg font-black text-slate-900">Quét mã QR</DialogTitle>
                <DialogDescription className="text-xs text-slate-600 mt-0.5">
                  Mã đơn: <span className="font-mono font-semibold text-slate-800">{order.code}</span>
                </DialogDescription>
              </div>
              {!qrImage && !qrData && paymentUrl && (
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-slate-800">
                    Số tiền: <span className="font-mono text-[#1657CB]">{formatMoney(attemptAmount)}</span>
                  </span>
                  <a
                    href={paymentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white/80 hover:bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1657CB] shadow-2xs transition-colors"
                  >
                    Mở tab mới <ExternalLink className="size-3" />
                  </a>
                </div>
              )}
            </div>

            {/* Nội dung QR */}
            {!qrImage && !qrData && paymentUrl ? (
              <div className="flex-1 min-h-0 px-6 pb-4 flex flex-col gap-2">
                <div className="w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                  <iframe
                    src={paymentUrl}
                    title="Mã QR thanh toán EPAY"
                    className="w-full h-[min(460px,56vh)] border-0 bg-white"
                    onLoad={(e) => {
                      try {
                        if (e.currentTarget.contentWindow?.location.origin === window.location.origin) {
                          void checkStatus(true);
                        }
                      } catch {
                        // Cross-origin while hosted on EPAY
                      }
                    }}
                  />
                </div>
                <p className="text-xs text-slate-600 flex items-center justify-center gap-1.5">
                  <Loader2 className="size-3 animate-spin" /> Đang chờ EPAY xác nhận thanh toán...
                </p>
              </div>
            ) : (
              <div className="flex-1 px-6 pb-5 grid grid-cols-2 gap-4 items-center min-h-[300px]">
                {/* Cột trái: hướng dẫn */}
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="size-16 rounded-2xl bg-white/50 flex items-center justify-center">
                    <Smartphone className="size-9 text-slate-700" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    Số tiền thanh toán <span className="text-[#1657CB]">{formatMoney(attemptAmount)}</span>
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Quét mã QR bằng ứng dụng ngân hàng hoặc ví điện tử để thực hiện thanh toán.
                  </p>
                </div>

                {/* Cột phải: QR code */}
                <div className="flex flex-col items-center gap-2">
                  <div className="bg-white rounded-2xl p-3 shadow-sm">
                    {qrImage ? (
                      <img src={qrImage} alt="Mã QR thanh toán" className="size-36 object-contain" />
                    ) : qrData ? (
                      <div className="size-36 flex items-center justify-center">
                        <Loader2 className="size-8 animate-spin text-[#1657CB]" />
                      </div>
                    ) : (
                      <div className="size-36 flex items-center justify-center text-center text-xs text-rose-700 px-2">
                        EPAY chưa trả về mã QR hoặc đường dẫn thanh toán.
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 animate-pulse flex items-center gap-1.5">
                    <Loader2 className="size-3 animate-spin" /> Chờ phản hồi...
                  </p>
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="px-6 pb-5 flex items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep("select")}
                className="text-xs text-slate-700 hover:text-slate-900 hover:bg-white/50 gap-1.5"
              >
                <ArrowLeft className="size-3.5" /> Quay lại
              </Button>
              <Button
                type="button"
                size="sm"
                className="ml-auto bg-[#1657CB] hover:bg-[#1249AF] text-xs text-white"
                onClick={() => void checkStatus(false)}
              >
                Kiểm tra thanh toán
              </Button>
            </div>
          </div>
        )}

        {/* ─── BƯỚC 3: Đang xử lý ─── */}
        {step === "processing" && (
          <div className="bg-[#dce8f7] flex flex-col min-h-[400px]">
            <div className="px-6 pt-5 pb-4">
              <SascoLogo />
            </div>
            <div className="px-6 pb-2">
              <DialogTitle className="text-lg font-black text-slate-900">Thanh Toán Hoàn Tất</DialogTitle>
              <DialogDescription className="sr-only">Đang xử lý thanh toán</DialogDescription>
            </div>

            <div className="px-6 pb-4 space-y-1">
              <div className="flex justify-between text-sm text-slate-700">
                <span>Tổng ({order.lines.length} sản phẩm)</span>
                <span className="font-mono font-semibold">{formatMoney(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-300/50">
                <span>Tổng cộng</span>
                <span className="font-mono">{formatMoney(order.totalAmount)}</span>
              </div>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center gap-4 pb-10">
              <Loader2 className="size-14 animate-spin text-emerald-600" />
              <p className="text-lg font-black text-emerald-700">Đang xử lý...</p>
            </div>
          </div>
        )}

        {/* ─── BƯỚC 4: Thành công ─── */}
        {step === "success" && (
          <div className="bg-[#dce8f7] flex flex-col min-h-[400px]">
            <div className="px-6 pt-5 pb-4">
              <SascoLogo />
            </div>
            <div className="px-6 pb-2">
              <DialogTitle className="text-lg font-black text-slate-900">Thanh Toán Hoàn Tất</DialogTitle>
              <DialogDescription className="sr-only">Thanh toán thành công</DialogDescription>
            </div>

            <div className="flex-1 grid grid-cols-2 gap-4 px-6 pb-5 items-stretch">
              {/* Trái: chú ý tới nhân viên */}
              <div className="flex flex-col items-center justify-center gap-3 text-center bg-white/75 rounded-2xl border border-amber-200 p-5 shadow-2xs">
                <div className="size-12 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center">
                  <AlertCircle className="size-6 text-amber-600" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                    Nhắc nhở khách mang đủ sản phẩm và giấy tờ trước khi rời cửa hàng.
                  </p>
                </div>
              </div>

              {/* Phải: check thanh toán hoàn tất */}
              <div className="flex flex-col items-center justify-center gap-3 text-center bg-white/85 rounded-2xl border border-emerald-300 p-5 shadow-2xs">
                <CheckCircle className="size-14 text-emerald-600 stroke-[1.5]" />
                <p className="text-base font-black text-slate-900">Thanh Toán Hoàn Tất</p>
              </div>
            </div>

            <div className="px-6 pb-5 flex gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 text-xs bg-white/60 hover:bg-white border-slate-300"
                onClick={() => {
                  onClose();
                  onReceiptOpen("invoice");
                }}
              >
                In hóa đơn
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 text-xs bg-white/60 hover:bg-white border-slate-300"
                onClick={() => {
                  onClose();
                  onReceiptOpen("receipt");
                }}
              >
                In biên lai
              </Button>
              <Button
                type="button"
                size="sm"
                className="flex-1 text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white font-bold"
                onClick={onClose}
              >
                Hoàn tất
              </Button>
            </div>
          </div>
        )}

        {/* ─── Thanh toán thẻ ─── */}
        {step === "card-waiting" && (
          <div className="bg-white flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 pr-14">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-xs shrink-0">
                  <CreditCard className="size-5" />
                </span>
                <div>
                  <DialogTitle
                    className="text-base font-bold text-slate-900 cursor-pointer select-none hover:text-emerald-700 transition-colors"
                    onClick={handleTitleClick}
                    onDoubleClick={handleTitleDoubleClick}
                  >
                    Thanh toán thẻ ngân hàng
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500">
                    Mã đơn: <span className="font-mono font-semibold text-slate-800">{order.code}</span>
                  </DialogDescription>
                </div>
              </div>
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap transition-colors ${isCardWarningTime
                  ? "bg-rose-50 text-rose-700 border-rose-200 animate-pulse"
                  : "bg-blue-50 text-[#1657CB] border-blue-200/70"
                  }`}
              >
                <Clock className="size-3.5 shrink-0" />
                <span>Hiệu lực: <strong>{String(Math.floor(timeLeft / 60)).padStart(2, "0")}:{String(timeLeft % 60).padStart(2, "0")}</strong></span>
              </div>
            </div>

            <div className="p-6 space-y-4 bg-white">
              {cardError && (
                <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                  <div>
                    <p className="font-semibold text-rose-900">Thanh toán bị từ chối</p>
                    <p className="mt-0.5">{cardError}</p>
                  </div>
                </div>
              )}
              {isCardWarningTime && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <AlertCircle className="size-4 shrink-0 text-amber-600" />
                  <span>Giao dịch sắp hết thời gian chờ quẹt thẻ. Vui lòng quẹt thẻ trên máy EDC ngay.</span>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <span className="relative flex size-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full size-3 bg-emerald-500"></span>
                    </span>
                    <span className="text-xs font-semibold text-slate-800">Đầu đọc thẻ EDC đang chờ</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">EDC • Quầy thu ngân</span>
                </div>

                <div className="text-center py-2 space-y-1 bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
                  <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Số tiền cần thanh toán</span>
                  <div className="text-3xl font-extrabold font-mono text-emerald-700 tracking-tight">
                    {formatMoney(attemptAmount)}
                  </div>
                  <p className="text-xs text-slate-500">Khách cắm, chạm hoặc quẹt thẻ trên thiết bị EDC</p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {[
                    { icon: <Wifi className="size-4.5 -rotate-90" />, label: "Chạm thẻ", sub: "Contactless", color: "blue" },
                    { icon: <CreditCard className="size-4.5" />, label: "Cắm thẻ Chip", sub: "Chuẩn EMV", color: "emerald" },
                    { icon: <ArrowRightLeft className="size-4.5" />, label: "Quẹt thẻ từ", sub: "Magnetic", color: "amber" },
                  ].map((m) => (
                    <div key={m.label} className={`flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-slate-200 text-center shadow-2xs hover:border-${m.color}-300 transition-colors`}>
                      <div className={`size-9 rounded-lg bg-${m.color}-50 text-${m.color}-600 flex items-center justify-center mb-1.5`}>
                        {m.icon}
                      </div>
                      <span className="text-xs font-semibold text-slate-800">{m.label}</span>
                      <span className="text-[10px] text-slate-500">{m.sub}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                <span className="font-medium text-slate-500 text-[11px] flex items-center gap-1"><ShieldCheck className="size-3.5" /> Chấp nhận tất cả thẻ:</span>
                <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                  {["Visa", "Mastercard", "JCB", "Napas"].map((n) => (
                    <span key={n} className="px-2 py-0.5 bg-white rounded border border-slate-200">{n}</span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="card-number" className="text-xs text-slate-700 font-medium">
                    Số thẻ thanh toán <span className="text-destructive font-bold">*</span>
                  </Label>
                  {cardNumber && (
                    <span className="text-[11px] font-mono font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="size-3" /> Đã nhận thẻ
                    </span>
                  )}
                </div>
                <Input
                  id="card-number"
                  value={cardNumber}
                  onChange={(e) => {
                    setCardNumber(e.target.value);
                    if (cardError) setCardError(null);
                  }}
                  className="font-mono text-sm h-10 tracking-wider"
                  placeholder="VD: 4111 1111 1111 1111"
                  autoFocus
                  disabled={working}
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCardResolve(false, "Thu ngân hủy giao dịch quẹt thẻ", false)}
                disabled={working}
                className="text-xs gap-1.5"
              >
                <ArrowLeft className="size-3.5" /> Quay lại
              </Button>
              <Button
                type="button"
                size="sm"
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 h-9"
                disabled={working || !cardNumber.trim()}
                onClick={() => void handleCardConfirm()}
              >
                <CreditCard className="size-3.5 mr-1.5" />
                {working ? "Đang xử lý..." : "Xác nhận quẹt thẻ"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

