import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Copy, ExternalLink, QrCode, Smartphone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import QRCode from "qrcode";
import { copyToClipboard } from "@/lib/clipboard";

interface QrPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  attemptId: string;
  orderCode: string;
  amount: number;
  qrData?: string;
  paymentUrl?: string;
  expiresAt?: string;
  onCheckStatus: (attemptId: string, silent?: boolean) => Promise<unknown>;
}

export function QrPaymentDialog({ open, onClose, attemptId, orderCode, amount, qrData, paymentUrl, expiresAt, onCheckStatus }: QrPaymentDialogProps) {
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [qrImage, setQrImage] = useState<string | null>(null);

  const checkStatus = useCallback(async (silent = false) => {
    setChecking(true);
    try {
      const result = await onCheckStatus(attemptId, silent) as { status?: string } | null;
      if (result?.status === "paid" || result?.status === "draft") onClose();
    } finally { setChecking(false); }
  }, [attemptId, onCheckStatus, onClose]);

  useEffect(() => {
    if (!open || !expiresAt) return;
    const update = () => setSecondsLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [open, expiresAt]);

  useEffect(() => {
    if (!open || !qrData || qrData.startsWith("data:image/")) {
      setQrImage(qrData?.startsWith("data:image/") ? qrData : null);
      return;
    }
    let active = true;
    QRCode.toDataURL(qrData, { errorCorrectionLevel: "M", margin: 2, width: 240, color: { dark: "#0f172a", light: "#ffffff" } })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(null); });
    return () => { active = false; };
  }, [open, qrData]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      void checkStatus(true);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [open, checkStatus]);

  const checkNow = async () => {
    await checkStatus(false);
  };
  const copyQr = async () => {
    if (!qrData) return;
    await navigator.clipboard.writeText(qrData);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCopy = async () => {
    if (qrData) {
      await copyToClipboard(qrData);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };
  const timerText = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const isImage = Boolean(qrImage);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-[620px] p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 pr-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1657CB] border border-blue-100"><QrCode className="size-5" /></span>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900">Thanh toán qua EPAY</DialogTitle>
              <DialogDescription className="text-xs text-slate-500">Mã đơn: <span className="font-mono font-semibold text-slate-800">{orderCode}</span></DialogDescription>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-mono text-blue-700">
            <Clock className="size-3.5" /> {secondsLeft > 0 ? timerText : "Đã hết hạn"}
          </div>
        </div>

        <div className="p-7 space-y-5 bg-white flex flex-col items-center">
          <div className="flex min-h-52 w-full max-w-sm items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
            {isImage ? (
              <img src={qrImage ?? ""} alt="Mã QR thanh toán EPAY" className="max-h-56 max-w-full object-contain" />
            ) : paymentUrl ? (
              <div className="space-y-3">
                <QrCode className="mx-auto size-14 text-[#1657CB]" />
                <p className="text-sm font-medium text-slate-800">Mở trang thanh toán EPAY để xem mã QR</p>
                <a href={paymentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#1657CB] px-4 py-2 text-sm font-semibold text-white">
                  Mở trang thanh toán <ExternalLink className="size-4" />
                </a>
              </div>
            ) : (
              <p className="text-sm text-rose-700">EPAY chưa trả về mã QR hoặc đường dẫn thanh toán. Vui lòng thử tạo lại giao dịch.</p>
            )}
          </div>

          <div className="text-center space-y-1">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Số tiền cần thanh toán</span>
            <div className="text-2xl font-bold font-mono text-[#1657CB]">{new Intl.NumberFormat("vi-VN").format(amount)} ₫</div>
          </div>

          <div className="w-full rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
            <Smartphone className="size-4 shrink-0 text-[#1657CB] mt-0.5" />
            <span>Khách mở ứng dụng ngân hàng, quét mã QR trên trang EPAY và xác nhận thanh toán. Đơn chỉ được ghi nhận đã thanh toán sau khi EPAY xác nhận.</span>
          </div>

          {qrData && !isImage && (
            <div className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
              <span className="text-muted-foreground truncate font-mono">{qrData}</span>
              <button type="button" onClick={copyQr} className="ml-3 flex shrink-0 items-center gap-1 text-xs font-medium text-slate-700">
                {copied ? <><Check className="size-3 text-emerald-600" /> Đã chép</> : <><Copy className="size-3" /> Sao chép</>}
              </button>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
          <Button type="button" className="bg-[#1657CB] hover:bg-[#1249AF]" disabled={checking} onClick={() => void checkNow()}>
            {checking ? "Đang kiểm tra..." : "Kiểm tra thanh toán"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
