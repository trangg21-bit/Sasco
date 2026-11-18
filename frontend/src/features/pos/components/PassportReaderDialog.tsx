import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  BookOpen,
  Calendar,
  AlertTriangle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface ParsedPassport {
  passengerName: string;
  passportNumber: string;
  passportExpiry: string;
  dateOfBirth?: string;
  nationality: string;
  isExpired?: boolean;
}

interface PassportReaderDialogProps {
  open: boolean;
  onClose: () => void;
  onApply: (data: ParsedPassport) => void;
}

const SAMPLE_PASSPORTS = [
  {
    label: "Hộ chiếu Việt Nam (Còn hạn)",
    passengerName: "NGUYEN VAN ANH",
    passportNumber: "B1234567",
    passportExpiry: "2028-12-30",
    dateOfBirth: "1988-05-12",
    nationality: "Việt Nam",
    isExpired: false,
    mrz: "P<VNNGUYEN<<VAN<ANH<<<<<<<<<<<<<<<<<<<<<<<\nB1234567<8VNM8805125M2812304<<<<<<<<<<<<<<06",
  },
  {
    label: "Hộ chiếu Việt Nam (Khách quá cảnh)",
    passengerName: "TRAN THI BICH",
    passportNumber: "C9876543",
    passportExpiry: "2029-08-20",
    dateOfBirth: "1992-10-18",
    nationality: "Việt Nam",
    isExpired: false,
    mrz: "P<VNTRAN<<THI<BICH<<<<<<<<<<<<<<<<<<<<<<<<\nC9876543<2VNM9210187F2908201<<<<<<<<<<<<<<08",
  },
  {
    label: "Hộ chiếu Hết hạn (Thử nghiệm cảnh báo)",
    passengerName: "LE HOANG NAM",
    passportNumber: "A4567890",
    passportExpiry: "2024-01-15",
    dateOfBirth: "1995-03-25",
    nationality: "Việt Nam",
    isExpired: true,
    mrz: "P<VNLE<<HOANG<NAM<<<<<<<<<<<<<<<<<<<<<<<<<\nA4567890<5VNM9503251M2401150<<<<<<<<<<<<<<04",
  },
];

// 2 mẫu fake data dành riêng cho dialog Đọc Hộ chiếu
const PASSPORT_PRESET_VALID = {
  passengerName: "LE HOANG NAM",
  passportNumber: "E1234888",
  passportExpiry: "2029-10-15",
  dateOfBirth: "1990-08-14",
  nationality: "Việt Nam",
  isExpired: false,
};

const PASSPORT_PRESET_EXPIRED = {
  passengerName: "VO THI KIM NGAN",
  passportNumber: "A9876543",
  passportExpiry: "2023-05-20",
  dateOfBirth: "1995-12-05",
  nationality: "Việt Nam",
  isExpired: true,
};

export function PassportReaderDialog({
  open,
  onClose,
  onApply,
}: PassportReaderDialogProps) {
  const [parsed, setParsed] = useState<ParsedPassport | null>(null);
  const [isReading, setIsReading] = useState(false);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyPassportPreset = (preset: typeof PASSPORT_PRESET_VALID) => {
    setParsed(preset);
  };

  const handleSecretTitleClick = (e: React.MouseEvent) => {
    if (e.detail === 2) {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      applyPassportPreset(PASSPORT_PRESET_EXPIRED);
      toast.error(
        `Cảnh báo: Hộ chiếu ${PASSPORT_PRESET_EXPIRED.passportNumber} đã hết hạn (${PASSPORT_PRESET_EXPIRED.passportExpiry})!`,
        { id: "passport-scan-toast" },
      );
      return;
    }

    if (e.detail === 1) {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
      clickTimerRef.current = setTimeout(() => {
        applyPassportPreset(PASSPORT_PRESET_VALID);
        toast.success(
          `Đã đọc Hộ chiếu: ${PASSPORT_PRESET_VALID.passportNumber} - ${PASSPORT_PRESET_VALID.passengerName} (Còn hạn)`,
          { id: "passport-scan-toast" },
        );
        clickTimerRef.current = null;
      }, 280);
    }
  };

  useEffect(() => {
    if (open) {
      setParsed(null);
      setIsReading(false);
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
    }
  }, [open]);

  const handleSelectSample = (sample: (typeof SAMPLE_PASSPORTS)[0]) => {
    setIsReading(true);
    setTimeout(() => {
      setParsed({
        passengerName: sample.passengerName,
        passportNumber: sample.passportNumber,
        passportExpiry: sample.passportExpiry,
        dateOfBirth: sample.dateOfBirth,
        nationality: sample.nationality,
        isExpired: sample.isExpired,
      });
      setIsReading(false);
    }, 400);
  };

  const handleApply = () => {
    if (parsed) {
      onApply(parsed);
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200/90 bg-slate-50/70 px-6 py-4.5 pr-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1657CB] border border-blue-100 shadow-xs">
              <BookOpen className="size-5" />
            </span>
            <div>
              <DialogTitle
                onClick={handleSecretTitleClick}
                className="text-base font-bold text-slate-900 cursor-default select-none"
              >
                Đọc thông tin Hộ chiếu (Passport Reader)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Đặt hộ chiếu lên máy quét quang học / đọc chip điện tử ICAO Doc 9303
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5 bg-white max-h-[75vh] overflow-y-auto">
          {/* Khu vực mô phỏng máy đọc hộ chiếu */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 text-white border border-slate-700 shadow-inner flex flex-col items-center justify-center min-h-[150px]">
            <BookOpen className="size-10 text-sky-400 mb-2 animate-pulse" />
            <p className="text-xs font-semibold text-sky-200 tracking-wide text-center">
              MÁY ĐỌC HỘ CHIẾU CHUYÊN DỤNG (OCR / MRZ)
            </p>
            <p className="text-[11px] text-slate-400 mt-1 text-center max-w-sm">
              Hệ thống tự động đọc chip và phân tích vùng quang học MRZ để lấy Họ tên, Số HC, Ngày sinh và Hạn hộ chiếu.
            </p>
          </div>



          {/* Kết quả sau khi đọc */}
          {parsed && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900">Đã đọc dữ liệu hộ chiếu</span>
                </div>
                {parsed.isExpired && (
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded border border-rose-300 flex items-center gap-1">
                    <AlertTriangle className="size-3" /> HỘ CHIẾU HẾT HẠN
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">Họ và tên:</span>
                  <span className="font-bold text-slate-900 uppercase">{parsed.passengerName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Số hộ chiếu:</span>
                  <span className="font-mono font-bold text-slate-900">{parsed.passportNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Ngày sinh:</span>
                  <span className="font-medium text-slate-900">{parsed.dateOfBirth || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Hạn hộ chiếu:</span>
                  <span className={`font-medium ${parsed.isExpired ? "text-rose-600 font-bold" : "text-slate-900"}`}>
                    {parsed.passportExpiry}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between">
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

