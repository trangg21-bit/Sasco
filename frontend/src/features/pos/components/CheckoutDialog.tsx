import { useState, useCallback, useEffect, useRef } from "react";
import {
  QrCode,
  CreditCard,
  Check,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Smartphone,
  Wifi,
  ArrowRightLeft,
  ShieldCheck,
  Clock,
  AlertCircle,
  ExternalLink,
  Monitor,
  RefreshCw,
  X,
} from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import QRCode from "qrcode";
import { CustomerDisplayCheckoutMode, CustomerDisplayLanguage, EpayProviderStatus } from "@/constants/pos.constants";
import { PosOrderStatus, PosPaymentStatus, type SalesOrderView } from "@/lib/admin-api";
import { formatProviderDisplayInfo, type CustomerQrSession } from "../customer-display-sync";

type CheckoutStep =
  | "select"       // Chọn phương thức thanh toán
  | "qr-waiting"   // Chờ QR (ảnh 2)
  | "card-waiting" // Chờ quẹt thẻ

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
  onSimulate: (attemptId: string, success: boolean, reason?: string) => Promise<SalesOrderView | null>;
  onCheckEpayPayment: (attemptId: string, silent?: boolean) => Promise<unknown>;
  onDisplayStateChange?: (state: {
    mode: CustomerDisplayCheckoutMode;
    qrSession: CustomerQrSession | null;
  }) => void;
  onOpenCustomerDisplay?: () => void;
  customerDisplayConnected?: boolean;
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
  onDisplayStateChange,
  onOpenCustomerDisplay,
  customerDisplayConnected = false,
}: CheckoutDialogProps) {
  const [paymentStep, setStep] = useState<CheckoutStep>("select");
  const step = order.status === PosOrderStatus.Paid ? "success" : paymentStep;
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
  useEffect(() => () => {
    if (clickTimeoutRef.current !== null) window.clearTimeout(clickTimeoutRef.current);
  }, []);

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

  const activeQrAttempt = attemptId
    ? order.payments.find((p) => p.id === attemptId)
    : undefined;
  const activeQrProviderStatus = activeQrAttempt?.providerStatus ?? null;
  const isQrProcessing =
    activeQrProviderStatus === EpayProviderStatus.Processing ||
    activeQrProviderStatus === EpayProviderStatus.PartnerProcessing;
  const isQrCancelled = activeQrProviderStatus === EpayProviderStatus.Cancelled;
  const isQrFailed =
    activeQrAttempt?.status === PosPaymentStatus.Failed ||
    activeQrProviderStatus === EpayProviderStatus.Failed ||
    isQrCancelled;
  const isQrExpired = Boolean(expiresAt && secondsLeft <= 0 && !isQrProcessing && !isQrFailed);
  const activeQrProviderInfo = activeQrAttempt
    ? formatProviderDisplayInfo(activeQrAttempt, CustomerDisplayLanguage.Vi, order.paidAt)
    : null;
  const successAttempt = order.payments.find((p) => p.status === PosPaymentStatus.Success) ?? null;
  const successProviderInfo =
    step === "success"
      ? formatProviderDisplayInfo(successAttempt, CustomerDisplayLanguage.Vi, order.paidAt)
      : null;

  useEffect(() => {
    if (!onDisplayStateChange) return;
    if (!open) {
      onDisplayStateChange({ mode: CustomerDisplayCheckoutMode.None, qrSession: null });
      return;
    }
    if (step === "qr-waiting" && attemptId) {
      onDisplayStateChange({
        mode: CustomerDisplayCheckoutMode.Qr,
        qrSession: {
          attemptId,
          amount: attemptAmount,
          qrData,
          paymentUrl,
          expiresAt,
          providerStatus: activeQrProviderStatus,
        },
      });
      return;
    }
    if (step === "card-waiting") {
      onDisplayStateChange({ mode: CustomerDisplayCheckoutMode.Card, qrSession: null });
      return;
    }
    if (step === "select") {
      onDisplayStateChange({ mode: CustomerDisplayCheckoutMode.Select, qrSession: null });
      return;
    }
    onDisplayStateChange({ mode: CustomerDisplayCheckoutMode.None, qrSession: null });
  }, [
    open,
    step,
    attemptId,
    attemptAmount,
    qrData,
    paymentUrl,
    expiresAt,
    activeQrProviderStatus,
    onDisplayStateChange,
  ]);

  // Auto-poll QR payment status
  const checkStatus = useCallback(
    async (silent = false) => {
      if (!attemptId) return;
      try {
        await onCheckEpayPayment(attemptId, silent);
      } catch {
        // silent
      }
    },
    [attemptId, onCheckEpayPayment],
  );

  useEffect(() => {
    if (!open || step !== "qr-waiting") return;
    const intervalMs = isQrProcessing ? 3000 : 4500;
    const timer = window.setInterval(() => void checkStatus(true), intervalMs);
    return () => window.clearInterval(timer);
  }, [open, step, isQrProcessing, checkStatus]);

  // Generate QR image for cashier backup scan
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
        const result = await onSimulate(activeAttemptId, success, reason);
        if (!result || (success && result.status !== PosOrderStatus.Paid)) {
          throw new Error("Backend chưa xác nhận ghi nhận thanh toán.");
        }
        if (success) {
          setCardError(null);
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

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        showCloseButton={step !== "success"}
        className={step === "success"
          ? "w-[calc(100%-2rem)] max-w-[480px] gap-0 overflow-y-auto rounded-3xl p-0 shadow-[0_26px_80px_rgba(10,24,50,0.4)] sm:rounded-3xl"
          : step === "qr-waiting"
            ? "flex flex-col gap-0 w-[95vw] max-w-[780px] sm:max-w-[780px] max-h-[94vh] p-0 overflow-hidden sm:rounded-2xl border-0 shadow-2xl"
            : "flex flex-col gap-0 w-[95vw] max-w-[760px] sm:max-w-[760px] max-h-[94vh] p-0 overflow-hidden sm:rounded-2xl border-0 shadow-2xl"}
      >
        {/* ─── BƯỚC 1: Chọn phương thức ─── */}
        {step === "select" && (
          <div className="w-full min-w-0 bg-white flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 pr-14 border-b border-slate-100">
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
              {onOpenCustomerDisplay && (
                <button
                  type="button"
                  onClick={onOpenCustomerDisplay}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 px-3 py-1 text-[11px] font-semibold text-slate-700 hover:text-[#1657CB] transition-colors cursor-pointer"
                >
                  <Monitor className="size-3.5" />
                  <span>{customerDisplayConnected ? "Màn hình khách: Đang đồng bộ" : "Mở màn hình khách"}</span>
                </button>
              )}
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

        {/* ─── BƯỚC 2: Quét mã QR (trái: các bước trạng thái, phải: QR dự phòng cho thu ngân) ─── */}
        {step === "qr-waiting" && (
          <div className="w-full min-w-0 bg-[#dce8f7] flex flex-col max-h-[94vh]">
            {/* Header giống mẫu Ảnh 2 */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-5 pb-3 pr-14">
              <SascoLogo />
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenCustomerDisplay && (
                  <button
                    type="button"
                    onClick={onOpenCustomerDisplay}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer ${
                      customerDisplayConnected
                        ? "bg-white/85 hover:bg-white text-emerald-700"
                        : "bg-amber-50 hover:bg-white text-amber-800"
                    }`}
                  >
                    <Monitor className="size-3.5" />
                    <span>{customerDisplayConnected ? "Đang hiện ở màn khách" : "Mở màn hình khách"}</span>
                  </button>
                )}
                {expiresAt && (
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-mono font-semibold whitespace-nowrap ${
                      isQrExpired || isQrFailed
                        ? "bg-rose-50 text-rose-700"
                        : secondsLeft <= 60
                          ? "bg-amber-50 text-amber-800 animate-pulse"
                          : "bg-white/75 text-[#1657CB]"
                    }`}
                  >
                    <Clock className="size-3.5 shrink-0" />
                    <span>{secondsLeft > 0 ? timerText : "Hết hạn"}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Title */}
            <div className="px-6 pb-3 flex flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <DialogTitle className="text-lg font-black text-slate-900">Quét mã QR</DialogTitle>
                <DialogDescription className="text-xs text-slate-600 mt-0.5 truncate">
                  Mã đơn: <span className="font-mono font-semibold text-slate-800">{order.code}</span>
                  {order.passengerName ? ` · ${order.passengerName}` : ""}
                </DialogDescription>
              </div>
              {!qrImage && !qrData && paymentUrl && (
                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/85 hover:bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1657CB] shadow-2xs transition-colors"
                >
                  Mở tab EPAY <ExternalLink className="size-3" />
                </a>
              )}
            </div>

            {/* Body 2 cột: Trái = các bước trạng thái (Ảnh 1), Phải = mã QR dự phòng (Ảnh 2) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-5">
              <div className="grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] gap-5 items-center">
                {/* Cột trái: trạng thái + số tiền + 3 bước tiến trình */}
                <div className="min-w-0 space-y-3">
                  {isQrFailed && (
                    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                      <div>
                        <p className="font-semibold text-rose-900">
                          {isQrCancelled ? "Giao dịch đã bị hủy" : "Thanh toán QR chưa thành công"}
                        </p>
                        <p className="mt-0.5">
                          {activeQrAttempt?.failureReason ||
                            "Khách hàng chưa hoàn tất thanh toán hoặc giao dịch bị từ chối."}
                        </p>
                      </div>
                    </div>
                  )}

                  {!isQrFailed && isQrExpired && (
                    <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      <AlertCircle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>
                        <p className="font-semibold text-amber-900">Mã QR đã hết hiệu lực</p>
                        <p className="mt-0.5">Bấm “Tạo lại mã QR” để cấp mã mới cho khách hàng.</p>
                      </div>
                    </div>
                  )}

                  {!customerDisplayConnected && onOpenCustomerDisplay && !isQrFailed && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/95 border border-amber-200 text-xs text-amber-900">
                      <div className="flex items-center gap-2 min-w-0">
                        <Monitor className="size-3.5 shrink-0 text-amber-600" />
                        <span className="truncate">Màn hình khách chưa mở — có thể quét QR bên cạnh hộ khách.</span>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenCustomerDisplay}
                        className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1657CB] border border-amber-200 hover:bg-blue-50 transition-colors cursor-pointer"
                      >
                        Mở ngay
                      </button>
                    </div>
                  )}

                  <div className="rounded-2xl border border-white/80 bg-white/95 p-4 shadow-xs space-y-3">
                    {/* Live status pill & amount */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div className="flex items-center gap-2 min-w-0">
                        {isQrFailed ? (
                          <span className="size-2.5 rounded-full bg-rose-500 shrink-0" />
                        ) : isQrExpired ? (
                          <span className="size-2.5 rounded-full bg-amber-500 shrink-0" />
                        ) : (
                          <span className="relative flex size-2.5 shrink-0">
                            <span
                              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                                isQrProcessing ? "bg-emerald-400" : "bg-[#1657CB]"
                              }`}
                            />
                            <span
                              className={`relative inline-flex rounded-full size-2.5 ${
                                isQrProcessing ? "bg-emerald-500" : "bg-[#1657CB]"
                              }`}
                            />
                          </span>
                        )}
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {isQrFailed
                            ? isQrCancelled
                              ? "Giao dịch đã hủy"
                              : "Thanh toán thất bại"
                            : isQrExpired
                              ? "Hết thời gian quét QR"
                              : isQrProcessing
                                ? "Khách đã quét QR · Đang chờ ngân hàng..."
                                : "Đang chờ khách hàng quét mã QR"}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold font-mono text-[#1657CB] bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100 tabular-nums">
                        {formatMoney(attemptAmount)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Mã GD:{" "}
                        <span className="font-mono font-semibold text-slate-700 break-all">
                          {activeQrAttempt?.referenceCode || attemptId || "—"}
                        </span>
                      </span>
                      {activeQrProviderInfo?.bankDisplayName && (
                        <span>
                          Ngân hàng:{" "}
                          <span className="font-semibold text-slate-700">
                            {activeQrProviderInfo.bankDisplayName}
                          </span>
                        </span>
                      )}
                    </div>

                    {/* 3-step live payment progress */}
                    <div className="space-y-3 pt-1">
                      {[
                        {
                          key: "display",
                          title: "Mã QR đã hiển thị trên màn hình khách hàng",
                          state: !qrData && !paymentUrl ? "warn" : "done",
                        },
                        {
                          key: "scan",
                          title: "Khách hàng quét QR bằng app Ngân hàng / Ví điện tử",
                          state: isQrProcessing
                            ? "done"
                            : isQrFailed || isQrExpired
                              ? "error"
                              : "active",
                        },
                        {
                          key: "confirm",
                          title: "Kết quả xác nhận từ Ngân hàng / EPAY",
                          state: isQrFailed
                            ? "error"
                            : isQrProcessing
                              ? "active"
                              : "idle",
                        },
                      ].map((item) => (
                        <div key={item.key} className="flex items-center gap-2.5 text-xs">
                          <span
                            className={`grid size-5 shrink-0 place-items-center rounded-full border ${
                              item.state === "done"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                                : item.state === "active"
                                  ? "border-blue-200 bg-blue-50 text-[#1657CB]"
                                  : item.state === "error"
                                    ? "border-rose-200 bg-rose-50 text-rose-600"
                                    : item.state === "warn"
                                      ? "border-amber-200 bg-amber-50 text-amber-600"
                                      : "border-slate-200 bg-slate-50 text-slate-400"
                            }`}
                          >
                            {item.state === "done" ? (
                              <Check className="size-3" />
                            ) : item.state === "active" ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : item.state === "error" || item.state === "warn" ? (
                              <AlertCircle className="size-3" />
                            ) : (
                              <Smartphone className="size-3" />
                            )}
                          </span>
                          <p
                            className={`min-w-0 flex-1 font-semibold leading-snug ${
                              item.state === "idle" ? "text-slate-500" : "text-slate-800"
                            }`}
                          >
                            {item.title}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Cột phải: Mã QR hiển thị sẵn để nhân viên quét hộ khi màn khách lỗi (Ảnh 2) */}
                <div className="flex flex-col items-center justify-center gap-2.5">
                  {!qrImage && !qrData && paymentUrl ? (
                    <div className="w-full max-w-[260px] overflow-hidden rounded-2xl border border-white bg-white shadow-sm">
                      <iframe
                        src={paymentUrl}
                        title="Mã QR thanh toán EPAY"
                        className="w-full h-[250px] border-0 bg-white"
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
                  ) : (
                    <div className="bg-white rounded-2xl p-3.5 shadow-sm">
                      {qrImage ? (
                        <img src={qrImage} alt="Mã QR thanh toán" className="size-40 object-contain" />
                      ) : qrData ? (
                        <div className="size-40 flex items-center justify-center">
                          <Loader2 className="size-8 animate-spin text-[#1657CB]" />
                        </div>
                      ) : (
                        <div className="size-40 flex items-center justify-center text-center text-xs text-rose-700 px-2">
                          EPAY chưa trả về mã QR hoặc đường dẫn thanh toán.
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-slate-700 font-medium flex items-center justify-center gap-1.5 text-center">
                    {!isQrFailed && !isQrExpired && <Loader2 className="size-3 animate-spin" />}
                    <span>
                      {isQrFailed
                        ? "Giao dịch không thành công"
                        : isQrExpired
                          ? "Mã QR đã hết hạn"
                          : isQrProcessing
                            ? "Đang xử lý..."
                            : "Chờ phản hồi..."}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 pb-5 pt-2 flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep("select")}
                className="text-xs text-slate-700 hover:text-slate-900 hover:bg-white/50 gap-1.5"
              >
                <ArrowLeft className="size-3.5" /> Quay lại
              </Button>
              <div className="flex items-center gap-2 ml-auto">
                {(isQrFailed || isQrExpired) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={working}
                    onClick={() => void handleStartQr()}
                    className="text-xs gap-1.5 bg-white/80 hover:bg-white"
                  >
                    <RefreshCw className="size-3.5" /> Tạo lại mã QR
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#1657CB] hover:bg-[#1249AF] text-xs text-white"
                  onClick={() => void checkStatus(false)}
                >
                  Kiểm tra thanh toán
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === "success" && (
          <div className="relative min-w-0 bg-white">
            <div className="relative isolate flex flex-col items-center overflow-hidden bg-[#102855] px-5 pb-7 pt-9 text-center text-white sm:px-8 sm:pb-8">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_0%,#315c9f_0%,transparent_66%),linear-gradient(125deg,#10234a_4%,#193e78_65%,#145362_120%)]" />
              <div aria-hidden="true" className="pointer-events-none absolute -right-23 -top-20 -z-10 size-66 rounded-full border border-white/15 shadow-[0_0_0_24px_rgba(255,255,255,0.05),0_0_0_48px_rgba(255,255,255,0.035)]" />
              <div aria-hidden="true" className="pointer-events-none absolute -bottom-25 -left-16 -z-10 size-55 rounded-full border border-sky-200/20 shadow-[0_0_0_24px_rgba(147,197,253,0.06)]" />
              <div aria-hidden="true" className="relative grid size-24 place-items-center rounded-full border border-emerald-200/35 bg-emerald-200/10 motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:fade-in motion-safe:duration-500">
                <span className="absolute -left-3 top-5 size-1.5 rotate-45 rounded-[1px] bg-emerald-200/80" />
                <span className="absolute -right-3 bottom-4 size-2 rotate-45 rounded-[1px] bg-sky-200/65" />
                <span className="grid size-[72px] place-items-center rounded-full bg-linear-to-br from-[#d2ffe9] to-[#7cf0c3] text-[#075940] shadow-[0_0_28px_rgba(123,240,194,0.35)] ring-1 ring-inset ring-white/55">
                  <Check className="size-10" strokeWidth={2.5} />
                </span>
              </div>
              <DialogTitle className="mt-5 text-[clamp(1.35rem,5.2vw,1.75rem)] font-bold leading-tight text-white">
                Thanh toán thành công
              </DialogTitle>
            </div>

            <div className="px-5 py-5 sm:px-8 sm:py-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-center sm:px-5">
                <p className="text-sm font-medium text-slate-600">Số tiền đã thanh toán</p>
                <p className="mt-1 break-words text-[clamp(1.75rem,7vw,2.5rem)] font-bold leading-tight tracking-tight text-[#102855] tabular-nums">
                  {formatMoney(order.totalAmount)}
                </p>
                <DialogDescription className="mt-3 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 border-t border-dashed border-slate-200 pt-3 text-xs text-slate-600">
                  <span>Mã đơn</span>
                  <strong className="break-all font-mono font-semibold text-slate-800">{order.code}</strong>
                </DialogDescription>
                {successProviderInfo && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-600">
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 border border-emerald-200">
                      {successProviderInfo.bankCode
                        ? `${successProviderInfo.bankDisplayName} (${successProviderInfo.bankCode})`
                        : successProviderInfo.bankDisplayName}
                    </span>
                    {successProviderInfo.referenceCode && (
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-700 border border-slate-200">
                        {successProviderInfo.referenceCode}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <Button type="button" className="mt-4 h-12 w-full gap-2 rounded-xl text-sm font-semibold" onClick={onClose}>
                Hoàn tất <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <DialogClose aria-label="Đóng" className="absolute right-3 top-3 grid size-9 cursor-pointer place-items-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <X className="size-4" aria-hidden="true" />
            </DialogClose>
          </div>
        )}

        {/* ─── Thanh toán thẻ ─── */}
        {step === "card-waiting" && (
          <div className="w-full min-w-0 bg-white flex flex-col">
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

