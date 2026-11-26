import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  QrCode,
  Plane,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Barcode,
  Keyboard,
  ArrowRight,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PosPassengerType } from "@/lib/admin-api";

export interface ParsedBoardingPass {
  passengerName: string;
  flightNumber: string;
  flightDestination: string;
  passengerType: string;
  seat?: string;
  gate?: string;
  rawCode: string;
}

interface BoardingPassScannerDialogProps {
  open: boolean;
  onClose: () => void;
  onApply: (data: ParsedBoardingPass) => void;
}

// Danh sách các mẫu thẻ lên tàu mô phỏng thực tế
const SAMPLE_BOARDING_PASSES = [
  {
    label: "Vietnam Airlines VN123 (Tokyo Narita)",
    airline: "Vietnam Airlines",
    passengerName: "NGUYEN VAN ANH",
    flightNumber: "VN123",
    flightDestination: "Tokyo Narita (NRT)",
    passengerType: PosPassengerType.Departure,
    seat: "12A",
    gate: "Gate 15",
    rawCode: "M1NGUYEN/VAN ANH      EVN0123 245Y012A0001 100",
  },
  {
    label: "Vietnam Airlines VN456 (Seoul Incheon)",
    airline: "Vietnam Airlines",
    passengerName: "TRAN THI BICH",
    flightNumber: "VN456",
    flightDestination: "Seoul Incheon (ICN)",
    passengerType: PosPassengerType.Transit,
    seat: "24C",
    gate: "Gate 08",
    rawCode: "M1TRAN/THI BICH       EVN0456 245Y024C0002 100",
  },
  {
    label: "Vietjet Air VJ828 (Osaka Kansai)",
    airline: "Vietjet Air",
    passengerName: "LE HOANG NAM",
    flightNumber: "VJ828",
    flightDestination: "Osaka Kansai (KIX)",
    passengerType: PosPassengerType.Departure,
    seat: "08B",
    gate: "Gate 22",
    rawCode: "M1LE/HOANG NAM        EVJ0828 245Y008B0003 100",
  },
];

// 2 mẫu fake data Xuất cảnh dành riêng cho dialog Quét thẻ lên tàu (khác data màn chính)
const BP_PRESET_1 = {
  passengerName: "LE HOANG NAM",
  flightNumber: "VJ828",
  flightDestination: "Osaka Kansai (KIX)",
  passengerType: PosPassengerType.Departure,
  seat: "08B",
  gate: "Gate 22",
  rawCode: "M1LE/HOANG NAM        EVJ0828 245Y008B0003 100",
};

const BP_PRESET_2 = {
  passengerName: "PHAM MINH DUC",
  flightNumber: "QH901",
  flightDestination: "Frankfurt (FRA)",
  passengerType: PosPassengerType.Departure,
  seat: "15A",
  gate: "Gate 12",
  rawCode: "M1PHAM/MINH DUC       EQH0901 245Y015A0004 100",
};

export function BoardingPassScannerDialog({
  open,
  onClose,
  onApply,
}: BoardingPassScannerDialogProps) {
  const [barcodeInput, setBarcodeInput] = useState("");
  const [parsed, setParsed] = useState<ParsedBoardingPass | null>(null);
  const [isScanning, setIsScanning] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyBoardingPreset = (preset: typeof BP_PRESET_1) => {
    setBarcodeInput(preset.rawCode);
    setParsed({
      passengerName: preset.passengerName,
      flightNumber: preset.flightNumber,
      flightDestination: preset.flightDestination,
      passengerType: preset.passengerType,
      seat: preset.seat,
      gate: preset.gate,
      rawCode: preset.rawCode,
    });
    setIsScanning(false);
  };

  const handleSecretTitleClick = (e: React.MouseEvent) => {
    if (e.detail === 2) {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      applyBoardingPreset(BP_PRESET_2);
      toast.success(
        `Đã đọc thẻ lên tàu: ${BP_PRESET_2.flightNumber} - ${BP_PRESET_2.passengerName}`,
        { id: "bp-scan-toast" },
      );
      return;
    }

    if (e.detail === 1) {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
      clickTimerRef.current = setTimeout(() => {
        applyBoardingPreset(BP_PRESET_1);
        toast.success(
          `Đã đọc thẻ lên tàu: ${BP_PRESET_1.flightNumber} - ${BP_PRESET_1.passengerName}`,
          { id: "bp-scan-toast" },
        );
        clickTimerRef.current = null;
      }, 280);
    }
  };

  useEffect(() => {
    if (open) {
      setBarcodeInput("");
      setParsed(null);
      setIsScanning(true);
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      // Tự động focus vào ô nhận tín hiệu đầu đọc mã vạch
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [open]);

  // Hàm phân tích chuỗi mã vạch Boarding Pass (chuẩn IATA BCBP hoặc format tùy biến)
  const parseBoardingPassString = (raw: string): ParsedBoardingPass => {
    const trimmed = raw.trim();

    // 1. Kiểm tra nếu là chuỗi mẫu có sẵn
    const matchedSample = SAMPLE_BOARDING_PASSES.find(
      (s) => s.rawCode === trimmed || trimmed.includes(s.flightNumber)
    );
    if (matchedSample) {
      return {
        passengerName: matchedSample.passengerName,
        flightNumber: matchedSample.flightNumber,
        flightDestination: matchedSample.flightDestination,
        passengerType: matchedSample.passengerType,
        seat: matchedSample.seat,
        gate: matchedSample.gate,
        rawCode: trimmed,
      };
    }

    // 2. Format IATA BCBP (bắt đầu bằng M1)
    // Ví dụ: M1NGUYEN/VAN ANH      EVN0123 245Y012A0001 100
    if (trimmed.startsWith("M1") && trimmed.includes("/")) {
      const namePart = trimmed.slice(2, 23).trim();
      const [last, first] = namePart.split("/");
      const fullName = first ? `${last} ${first}`.trim().toUpperCase() : last.toUpperCase();
      const flightMatch = trimmed.match(/([A-Z0-9]{2,3})\s?([0-9]{3,4})/);
      const flightNumber = flightMatch ? `${flightMatch[1]}${flightMatch[2]}` : "VN001";
      return {
        passengerName: fullName,
        flightNumber,
        flightDestination: "Quốc tế (Sân bay đến)",
        passengerType: PosPassengerType.Departure,
        seat: "15A",
        rawCode: trimmed,
      };
    }

    // 3. Format đơn giản phân tách bằng dấu gạch đứng hoặc phẩy (VD: VN123|NGUYEN VAN ANH|Tokyo Narita)
    if (trimmed.includes("|") || trimmed.includes(",")) {
      const parts = trimmed.split(/[|,]/).map((p) => p.trim());
      return {
        flightNumber: parts[0] || "VN123",
        passengerName: (parts[1] || "HANH KHACH").toUpperCase(),
        flightDestination: parts[2] || "Quốc tế",
        passengerType: PosPassengerType.Departure,
        rawCode: trimmed,
      };
    }

    // 4. Mặc định nếu quét được mã bất kỳ
    return {
      passengerName: "NGUYEN VAN ANH",
      flightNumber: trimmed.toUpperCase().slice(0, 7) || "VN123",
      flightDestination: "Tokyo Narita (NRT)",
      passengerType: PosPassengerType.Departure,
      seat: "12A",
      rawCode: trimmed,
    };
  };

  const handleScanSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!barcodeInput.trim()) return;
    const result = parseBoardingPassString(barcodeInput);
    setParsed(result);
    setIsScanning(false);
  };

  const handleSelectSample = (sample: (typeof SAMPLE_BOARDING_PASSES)[0]) => {
    setBarcodeInput(sample.rawCode);
    setParsed({
      passengerName: sample.passengerName,
      flightNumber: sample.flightNumber,
      flightDestination: sample.flightDestination,
      passengerType: sample.passengerType,
      seat: sample.seat,
      gate: sample.gate,
      rawCode: sample.rawCode,
    });
    setIsScanning(false);
  };

  const handleApply = () => {
    if (parsed) {
      onApply(parsed);
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-2xl">
        {/* Header chuẩn SASCO */}
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200/90 bg-slate-50/70 px-6 py-4.5 pr-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1657CB] border border-blue-100 shadow-xs">
              <Barcode className="size-5" />
            </span>
            <div>
              <DialogTitle
                onClick={handleSecretTitleClick}
                className="text-base font-bold text-slate-900 cursor-default select-none"
              >
                Quét thẻ lên tàu bay (Boarding Pass)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Đưa mã Barcode hoặc QR trên thẻ lên tàu vào vùng quét của máy đọc
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Thân popup */}
        <div className="min-h-0 flex-1 p-6 space-y-5 bg-white overflow-y-auto">
          {/* Vùng quét mô phỏng máy đọc barcode */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 p-6 text-white border border-slate-800 shadow-inner flex flex-col items-center justify-center min-h-[170px]">
            {/* Hiệu ứng tia laser đỏ quét mã */}
            <div className="absolute inset-x-0 h-0.5 bg-rose-500 shadow-[0_0_12px_2px_rgba(244,63,94,0.85)] animate-pulse pointer-events-none top-1/2 -translate-y-1/2" />

            {/* Khung ngắm quét mã thẻ */}
            <div className="relative border-2 border-dashed border-sky-400/50 rounded-xl px-10 py-5 bg-slate-800/40 backdrop-blur-xs flex flex-col items-center gap-2">
              <QrCode className="size-10 text-sky-400 animate-pulse" />
              <div className="text-center">
                <p className="text-xs font-semibold text-sky-200 tracking-wide">
                  ĐẦU ĐỌC ĐANG SẴN SÀNG QUÉT MÃ
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Đưa mã Barcode hoặc QR trên thẻ lên tàu vào vùng quét của máy đọc
                </p>
              </div>
            </div>

            {/* Input nhận tín hiệu từ máy quét Barcode USB thực tế */}
            <form onSubmit={handleScanSubmit} className="w-full mt-4 max-w-md">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    ref={inputRef}
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Nhận tín hiệu máy quét mã vạch hoặc nhập mã..."
                    className="h-9 text-xs bg-slate-800/90 border-slate-700 text-white placeholder:text-slate-400 font-mono"
                  />
                  <Keyboard className="size-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!barcodeInput.trim()}
                  className="h-9 text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white shrink-0"
                >
                  Xác nhận mã
                </Button>
              </div>
            </form>
          </div>



          {/* Kết quả bóc tách thông tin thẻ lên tàu (Boarding Pass Card) */}
          {parsed && (
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/70 via-sky-50/40 to-slate-50 p-4 space-y-3 shadow-xs animate-in fade-in">
              <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900">
                    Bóc tách dữ liệu thẻ lên tàu thành công
                  </span>
                </div>
                <span className="text-[11px] font-mono text-blue-700 font-semibold bg-white px-2 py-0.5 rounded border border-blue-200">
                  {parsed.flightNumber}
                </span>
              </div>

              {/* Chi tiết mô phỏng vé máy bay */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">Hành khách:</span>
                  <span className="font-bold text-slate-900 uppercase">{parsed.passengerName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Số hiệu chuyến bay:</span>
                  <span className="font-mono font-bold text-slate-900">{parsed.flightNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Điểm đến:</span>
                  <span className="font-semibold text-slate-900">{parsed.flightDestination}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Phân loại khách:</span>
                  <span className="font-semibold text-blue-700 capitalize">
                    {parsed.passengerType === PosPassengerType.Departure
                      ? "Xuất cảnh (Departure)"
                      : "Quá cảnh (Transit)"}
                  </span>
                </div>
              </div>

              {parsed.seat && (
                <div className="flex items-center gap-4 text-xs text-slate-600 pt-1 border-t border-blue-100/60 font-mono">
                  <span>Số ghế: <strong>{parsed.seat}</strong></span>
                  {parsed.gate && <span>Cửa ra máy bay: <strong>{parsed.gate}</strong></span>}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-xs h-9 px-4 border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            Đóng / Nhập tay
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={!parsed}
            onClick={handleApply}
            className="text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white shadow-sm font-semibold px-5 h-9 flex items-center gap-1.5"
          >
            <span>Điền vào đơn hàng</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

