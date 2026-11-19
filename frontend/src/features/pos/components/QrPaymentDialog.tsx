import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  QrCode,
  Smartphone,
  CheckCircle2,
  XCircle,
  Clock,
  Copy,
  Check,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/lib/clipboard";

interface QrPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  attemptId: string;
  orderCode: string;
  amount: number;
  qrData?: string;
  onSimulate: (attemptId: string, success: boolean, reason?: string) => Promise<unknown>;
}

function generateQrMatrix(seedStr: string, size = 25): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setReserved = (y: number, x: number, isRes = true) => {
    const rRow = reserved[y];
    if (rRow) rRow[x] = isRes;
  };

  const setMatrix = (y: number, x: number, val: boolean) => {
    const mRow = matrix[y];
    if (mRow) mRow[x] = val;
  };

  const addFinderPattern = (startX: number, startY: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const x = startX + c;
        const y = startY + r;
        if (x < size && y < size) {
          setReserved(y, x, true);
          const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setMatrix(y, x, isOuter || isInner);
        }
      }
    }
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const x = startX + c;
        const y = startY + r;
        if (x >= 0 && x < size && y >= 0 && y < size) {
          setReserved(y, x, true);
        }
      }
    }
  };

  addFinderPattern(0, 0);
  addFinderPattern(size - 7, 0);
  addFinderPattern(0, size - 7);

  for (let i = 8; i < size - 8; i++) {
    setReserved(6, i, true);
    setMatrix(6, i, i % 2 === 0);

    setReserved(i, 6, true);
    setMatrix(i, 6, i % 2 === 0);
  }

  const ax = size - 7;
  const ay = size - 7;
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const x = ax + c;
      const y = ay + r;
      if (x >= 0 && x < size && y >= 0 && y < size) {
        setReserved(y, x, true);
        const isBorder = Math.abs(r) === 2 || Math.abs(c) === 2;
        const isCenter = r === 0 && c === 0;
        setMatrix(y, x, isBorder || isCenter);
      }
    }
  }

  const midX = Math.floor(size / 2);
  const midY = Math.floor(size / 2);
  for (let r = -2; r <= 2; r++) {
    for (let c = -3; c <= 3; c++) {
      const y = midY + r;
      const x = midX + c;
      setReserved(y, x, true);
      setMatrix(y, x, false);
    }
  }

  let hash = 0x811c9dc5;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!reserved[y]?.[x]) {
        hash = (Math.imul(hash, 1664525) + 1013904223) | 0;
        setMatrix(y, x, ((hash >>> 16) & 1) === 1);
      }
    }
  }

  return matrix;
}

export function QrPaymentDialog({
  open,
  onClose,
  attemptId,
  orderCode,
  amount,
  qrData = "",
  onSimulate,
}: QrPaymentDialogProps) {
  const [processing, setProcessing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(300);
  const settledRef = useRef(false);

  const handleSimulate = useCallback(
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

  useEffect(() => {
    if (!open) return;
    settledRef.current = false;
    setTimeLeft(300);
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSimulate(false, "Mã QR đã hết hiệu lực (Quá thời gian thanh toán)");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [open, handleSimulate]);

  const qrMatrix = useMemo(
    () => generateQrMatrix(qrData || `${orderCode}-${amount}`),
    [qrData, orderCode, amount]
  );

  const formatMoney = (val: number) =>
    new Intl.NumberFormat("vi-VN").format(val) + " ₫";

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleCopy = async () => {
    if (qrData) {
      await copyToClipboard(qrData);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const matrixSize = qrMatrix.length;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleSimulate(false, "Thu ngân hủy / đóng mã QR")}>
      {/* Tăng chiều rộng lên max-w-[620px] để các button không bị dính vào nhau và không gian thoáng đãng */}
      <DialogContent className="max-w-[620px] p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-xl">
        {/* Header chuẩn SASCO: Nền trắng với border-b thanh lịch */}
        <div className="flex items-center justify-between border-b border-slate-200/90 bg-slate-50/50 px-6 py-4.5 pr-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1657CB] border border-blue-100 shadow-xs">
              <QrCode className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 whitespace-nowrap">
                Thanh toán mã QR động
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                <span>Mã đơn:</span>
                <span className="font-mono font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                  {orderCode}
                </span>
              </DialogDescription>
            </div>
          </div>

          {/* Badge đếm ngược */}
          <div className="flex items-center gap-1.5 bg-blue-50 text-[#1657CB] px-3 py-1.5 rounded-full text-xs font-mono font-medium border border-blue-200/70">
            <Clock className="size-3.5 text-[#1657CB] animate-pulse" />
            <span>Hiệu lực: <strong>{formatTimer(timeLeft)}</strong></span>
          </div>
        </div>

        {/* Thân popup: Bố cục dọc căn giữa toàn bộ */}
        <div className="p-7 space-y-5 bg-white flex flex-col items-center">
          {/* Mã QR nằm chính giữa */}
          <div className="relative p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
            {/* 4 góc ngắm quét màu xanh SASCO #1657CB */}
            <div className="absolute top-2.5 left-2.5 size-4 border-t-2 border-l-2 border-[#1657CB] rounded-tl-sm pointer-events-none" />
            <div className="absolute top-2.5 right-2.5 size-4 border-t-2 border-r-2 border-[#1657CB] rounded-tr-sm pointer-events-none" />
            <div className="absolute bottom-2.5 left-2.5 size-4 border-b-2 border-l-2 border-[#1657CB] rounded-bl-sm pointer-events-none" />
            <div className="absolute bottom-2.5 right-2.5 size-4 border-b-2 border-r-2 border-[#1657CB] rounded-br-sm pointer-events-none" />

            {/* QR SVG */}
            <div className="relative size-52 bg-white">
              <svg
                viewBox={`0 0 ${matrixSize} ${matrixSize}`}
                className="w-full h-full shape-rendering-crispEdges"
              >
                {qrMatrix.map((row, y) =>
                  row.map((filled, x) =>
                    filled ? (
                      <rect
                        key={`${x}-${y}`}
                        x={x}
                        y={y}
                        width={1}
                        height={1}
                        fill="#0f172a"
                        rx={0.15}
                      />
                    ) : null
                  )
                )}
              </svg>

              {/* Logo SASCO PAY ở giữa */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="bg-white px-2 py-0.5 rounded-md border border-slate-200 shadow-sm flex items-center gap-1">
                  <span className="text-[10px] font-black tracking-wider text-[#1657CB]">
                    SASCO
                  </span>
                  <span className="text-[9px] font-bold text-sky-600 bg-sky-50 px-1 rounded">
                    PAY
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Khối số tiền thanh toán */}
          <div className="text-center space-y-1">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
              Số tiền thanh toán
            </span>
            <div className="text-2xl font-bold font-mono text-[#1657CB] tracking-tight">
              {formatMoney(amount)}
            </div>
            <p className="text-[11px] text-slate-500">
              Quét bằng ứng dụng Ngân hàng hoặc Ví điện tử
            </p>
          </div>

          {/* Banner hướng dẫn thao tác */}
          <div className="w-full rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
            <Smartphone className="size-4 shrink-0 text-[#1657CB] mt-0.5" />
            <div className="leading-relaxed">
              Khách hàng mở ứng dụng ngân hàng hoặc ví điện tử để quét mã QR và xác nhận thanh toán.
            </div>
          </div>

          {/* Dòng dữ liệu mã QR với nút sao chép */}
          {qrData && (
            <div className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
              <span className="text-muted-foreground truncate max-w-[420px] font-mono">
                {qrData}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-xs text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1 transition-colors shrink-0 ml-3"
              >
                {copied ? (
                  <>
                    <Check className="size-3 text-emerald-600" />
                    <span className="text-emerald-600 font-semibold">Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Footer actions: Popup rộng 620px phân tách rõ ràng 2 bên, không bị dính vào nhau */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between gap-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs border-rose-200 text-rose-700 bg-rose-50/50 hover:bg-rose-100/60 font-medium h-9 px-4 shadow-xs"
            disabled={processing}
            onClick={() => handleSimulate(false, "Khách hàng hủy trên ứng dụng Ví")}
          >
            <XCircle className="size-3.5 mr-1.5 text-rose-600" /> Khách hủy / Thất bại
          </Button>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs font-medium h-9 px-4.5 border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-xs"
              disabled={processing}
              onClick={() => handleSimulate(false, "Thu ngân đóng mã QR / Chưa hoàn tất")}
            >
              Đóng
            </Button>

            <Button
              type="button"
              size="sm"
              className="text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white shadow-sm font-semibold px-5 h-9"
              disabled={processing}
              onClick={() => handleSimulate(true)}
            >
              <CheckCircle2 className="size-4 mr-1.5" />
              {processing ? "Đang xử lý..." : "Xác nhận đã thanh toán"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
