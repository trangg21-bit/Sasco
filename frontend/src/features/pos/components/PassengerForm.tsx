import { useState, useRef } from "react";
import {
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Info,
  Sparkles,
  Megaphone,
  Barcode,
  BookOpen,
  ScanLine,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Panel } from "@/components/app/PageHeader";
import { DateField, displayDate } from "@/components/common/DateField";
import { PosPassengerType, type SalesOrderView } from "@/lib/admin-api";
import {
  BoardingPassScannerDialog,
  type ParsedBoardingPass,
} from "./BoardingPassScannerDialog";
import {
  PassportReaderDialog,
  type ParsedPassport,
} from "./PassportReaderDialog";

interface PassengerFormProps {
  order: SalesOrderView | null;
  warehouseId: string;
  loading: boolean;
  onSubmit: (data: Record<string, unknown>) => void;
}

const PRESET_GD1 = {
  passengerName: "NGUYEN VAN ANH",
  passportNumber: "B1234567",
  passportExpiry: "2028-12-30",
  nationality: "Việt Nam",
  dateOfBirth: "1988-05-12",
  passengerType: PosPassengerType.Departure,
  flightNumber: "VN123",
  flightDestination: "Tokyo Narita (NRT)",
};

const PRESET_GD2 = {
  passengerName: "TRAN THI BICH",
  passportNumber: "C9876543",
  passportExpiry: "2029-08-20",
  nationality: "Việt Nam",
  dateOfBirth: "1992-10-18",
  passengerType: PosPassengerType.Transit,
  flightNumber: "VN456",
  flightDestination: "Seoul Incheon (ICN)",
};

export function PassengerForm({ order, warehouseId, loading, onSubmit }: PassengerFormProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showBoardingScanner, setShowBoardingScanner] = useState(false);
  const [showPassportReader, setShowPassportReader] = useState(false);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [name, setName] = useState("");
  const [passport, setPassport] = useState("");
  const [expiry, setExpiry] = useState("");
  const [nationality, setNationality] = useState("Việt Nam");
  const [dob, setDob] = useState("");
  const [type, setType] = useState<string>("");
  const [flight, setFlight] = useState("");
  const [dest, setDest] = useState("");

  const resetForm = () => {
    setName("");
    setPassport("");
    setExpiry("");
    setNationality("Việt Nam");
    setDob("");
    setType("");
    setFlight("");
    setDest("");
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
  };

  const handleSecretTitleClick = (e: React.MouseEvent) => {
    if (e.detail === 2) {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      applyPreset(PRESET_GD2);
      toast.success("Đã điền Mẫu GD2 (Quá cảnh)", { id: "preset-toast" });
      return;
    }

    if (e.detail === 1) {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
      clickTimerRef.current = setTimeout(() => {
        applyPreset(PRESET_GD1);
        toast.success("Đã điền Mẫu GD1 (Xuất cảnh)", { id: "preset-toast" });
        clickTimerRef.current = null;
      }, 280);
    }
  };

  const handleApplyBoardingPass = (data: ParsedBoardingPass) => {
    setName(data.passengerName);
    setFlight(data.flightNumber);
    setDest(data.flightDestination);
    setType(data.passengerType);
    toast.success(`Đã quét Boarding Pass: ${data.flightNumber} - ${data.passengerName}`);
  };

  const handleApplyPassport = (data: ParsedPassport) => {
    setName(data.passengerName);
    setPassport(data.passportNumber);
    setExpiry(data.passportExpiry);
    if (data.dateOfBirth) setDob(data.dateOfBirth);
    if (data.nationality) setNationality(data.nationality);
    if (data.isExpired) {
      toast.error(`Cảnh báo: Hộ chiếu ${data.passportNumber} đã hết hạn (${data.passportExpiry})!`);
    } else {
      toast.success(`Đã đọc Hộ chiếu: ${data.passportNumber} - ${data.passengerName}`);
    }
  };

  const applyPreset = (preset: typeof PRESET_GD1) => {
    setName(preset.passengerName);
    setPassport(preset.passportNumber);
    setExpiry(preset.passportExpiry);
    setNationality(preset.nationality);
    setDob(preset.dateOfBirth);
    setType(preset.passengerType);
    setFlight(preset.flightNumber);
    setDest(preset.flightDestination);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!warehouseId) return;
    if (!expiry) {
      toast.error("Vui lòng chọn hạn hộ chiếu");
      return;
    }
    if (!type) {
      toast.error("Vui lòng chọn loại khách");
      return;
    }
    onSubmit({
      passengerName: name.trim(),
      passportNumber: passport.trim(),
      passportExpiry: expiry || undefined,
      nationality: nationality.trim() || undefined,
      dateOfBirth: dob || undefined,
      passengerType: type,
      flightNumber: flight.trim(),
      flightDestination: dest.trim(),
    });
  };

  if (order) {
    const isExpired = order.passportExpiry && new Date(order.passportExpiry) < new Date();

    // Tính tuổi nếu có ngày sinh
    let age: number | null = null;
    if (order.dateOfBirth) {
      const dobDate = new Date(order.dateOfBirth);
      const diff = Date.now() - dobDate.getTime();
      age = Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
    }

    const isDepartureOrTransit =
      order.passengerType === PosPassengerType.Departure ||
      order.passengerType === PosPassengerType.Transit;
    const isArrival = order.passengerType === PosPassengerType.Arrival;
    const isUnder18 = age !== null && age < 18;

    return (
      <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs">
        {/* Hàng tóm tắt siêu gọn - Thu ngân không phải cuộn trang */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/70">
              {order.code}
            </span>
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">Khách:</span>
              <strong className="text-slate-900">{order.passengerName || "Chưa có"}</strong>
            </div>
            <div className="flex items-center gap-1 font-mono">
              <span className="text-muted-foreground">HC:</span>
              <span className="font-semibold text-slate-800">{order.passportNumber || "Chưa có"}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">Chuyến bay:</span>
              <span className="font-mono font-semibold text-slate-800">{order.flightNumber || "N/A"}</span>
              <span className="text-muted-foreground">({order.flightDestination || "N/A"})</span>
            </div>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              {order.passengerType === PosPassengerType.Departure
                ? "Xuất cảnh"
                : order.passengerType === PosPassengerType.Transit
                ? "Quá cảnh"
                : "Nhập cảnh"}
            </span>
            {isUnder18 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                <AlertTriangle className="size-3 text-amber-700" /> Dưới 18t (Không bán rượu/thuốc lá)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isDepartureOrTransit && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-300/80 text-[11px] text-amber-950 font-medium">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-600 text-white uppercase">
                  <Megaphone className="size-2.5" /> Nhắc khách
                </span>
                <span>Hải quan {order.flightDestination || "nước đến"}</span>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs px-2.5 text-slate-600 hover:text-slate-900"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? "Thu gọn ▲" : "Chi tiết ▾"}
            </Button>
          </div>
        </div>

        {/* Nội dung chi tiết mở rộng khi thu ngân bấm Xem chi tiết */}
        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground">Họ tên:</span>
                <p className="font-semibold text-slate-900">{order.passengerName || "Chưa có"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Số hộ chiếu:</span>
                <p className="font-mono font-medium text-slate-900">{order.passportNumber || "Chưa có"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Hạn hộ chiếu:</span>
                <p className={`font-medium ${isExpired ? "text-destructive font-bold" : "text-slate-900"}`}>
                  {order.passportExpiry ? displayDate(order.passportExpiry) : "Không xác định"}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Loại khách:</span>
                <p className="font-medium text-primary capitalize">
                  {order.passengerType === PosPassengerType.Departure
                    ? "Xuất cảnh"
                    : order.passengerType === PosPassengerType.Transit
                    ? "Quá cảnh"
                    : "Nhập cảnh"}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Số hiệu bay:</span>
                <p className="font-mono font-medium text-slate-900">{order.flightNumber || "Chưa có"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Điểm đến:</span>
                <p className="font-medium text-slate-900">{order.flightDestination || "Chưa có"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Quốc tịch:</span>
                <p className="font-medium text-slate-900">{order.nationality || "Chưa có"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Thu ngân:</span>
                <p className="font-medium text-slate-900">{order.cashierName}</p>
              </div>
            </div>

            {isDepartureOrTransit ? (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="size-4.5 shrink-0 text-emerald-600 mt-0.5" />
                  <div className="leading-relaxed">
                    <span className="font-bold text-emerald-900">
                      Khách {order.passengerType === PosPassengerType.Departure ? "Xuất cảnh" : "Quá cảnh"}: Đủ điều kiện mua hàng
                    </span>
                    <p className="text-[11px] text-emerald-800 mt-0.5">
                      • <strong>Không giới hạn số lượng và trị giá hàng hóa bán ra tại quầy.</strong>
                    </p>
                  </div>
                </div>
                <div className="flex items-start sm:items-center gap-2 rounded-lg border border-amber-300/80 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-600 text-white shrink-0 tracking-wide uppercase">
                    <Megaphone className="size-3" /> Thu ngân nhắc khách
                  </span>
                  <span className="text-[11px] text-amber-900 font-medium leading-tight">
                    Vui lòng nhắc khách hàng tự kiểm tra quy định và hạn mức hải quan của nước đến: <strong>{order.flightDestination || "quốc gia đến"}</strong>.
                  </span>
                </div>
              </div>
            ) : isArrival ? (
              <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                <div className="flex items-start gap-2.5">
                  <Info className="size-4.5 shrink-0 text-amber-600 mt-0.5" />
                  <div className="leading-relaxed">
                    <span className="font-bold text-amber-900">Khách Nhập cảnh: Áp dụng định mức tiêu chuẩn</span>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      • Hàng hóa áp dụng định mức hành lý miễn thuế theo Nghị định 134/2016/NĐ-CP của Hải quan Việt Nam.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <Panel
        title={
          <span
            onClick={handleSecretTitleClick}
            className="cursor-default select-none"
          >
            1. Tiếp nhận khách & Thông tin chuyến bay
          </span>
        }
        action={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setShowBoardingScanner(true)}
              className="h-7.5 text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white shadow-xs font-semibold px-3 flex items-center gap-1.5"
            >
              <Barcode className="size-3.5" />
              <span>Quét Boarding Pass</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPassportReader(true)}
              className="h-7.5 text-xs border-blue-200 text-blue-700 bg-blue-50/70 hover:bg-blue-100/70 font-medium px-2.5 flex items-center gap-1.5"
            >
              <BookOpen className="size-3.5" />
              <span>Đọc Hộ chiếu</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7.5 text-xs text-slate-600 hover:text-slate-900 px-2.5"
              disabled={loading}
              onClick={resetForm}
            >
              <RotateCcw className="size-3 mr-1" /> Đặt lại
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="psg-name" className="text-xs">
                Họ và tên hành khách <span className="text-destructive font-bold">*</span>
              </Label>
              <Input
                id="psg-name"
                placeholder="VD: NGUYEN VAN ANH"
                value={name}
                onChange={(e) => setName(e.target.value.toUpperCase())}
                className="text-xs uppercase"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="psg-passport" className="text-xs">
                Số hộ chiếu <span className="text-destructive font-bold">*</span>
              </Label>
              <Input
                id="psg-passport"
                placeholder="VD: B1234567"
                value={passport}
                onChange={(e) => setPassport(e.target.value.toUpperCase())}
                className="text-xs font-mono uppercase"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="psg-expiry" className="text-xs">
                Hạn hộ chiếu <span className="text-destructive font-bold">*</span>
              </Label>
              <DateField
                id="psg-expiry"
                value={expiry}
                onChange={(v) => setExpiry(v ?? "")}
                placeholder="dd/mm/yyyy"
                clearable={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="psg-dob" className="text-xs">Ngày sinh (tính tuổi)</Label>
              <DateField
                id="psg-dob"
                value={dob}
                onChange={(v) => setDob(v ?? "")}
                placeholder="dd/mm/yyyy"
                min="1920-01-01"
                max={new Date().toISOString().split("T")[0]}
                clearable={false}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="psg-type" className="text-xs">
                Loại khách <span className="text-destructive font-bold">*</span>
              </Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="psg-type" className="text-xs">
                  <SelectValue placeholder="Chọn loại khách" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PosPassengerType.Departure}>Xuất cảnh (Departure)</SelectItem>
                  <SelectItem value={PosPassengerType.Transit}>Quá cảnh (Transit)</SelectItem>
                  <SelectItem value={PosPassengerType.Arrival}>Nhập cảnh (Arrival)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="psg-flight" className="text-xs">
                Số hiệu chuyến bay <span className="text-destructive font-bold">*</span>
              </Label>
              <Input
                id="psg-flight"
                placeholder="VD: VN123"
                value={flight}
                onChange={(e) => setFlight(e.target.value.toUpperCase())}
                className="text-xs font-mono uppercase"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="psg-dest" className="text-xs">
                Điểm đến <span className="text-destructive font-bold">*</span>
              </Label>
              <Input
                id="psg-dest"
                placeholder="VD: Tokyo Narita"
                value={dest}
                onChange={(e) => setDest(e.target.value)}
                className="text-xs"
                required
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={loading || !warehouseId} className="h-9 text-xs">
              {loading ? "Đang mở giao dịch..." : "Mở giao dịch bán hàng"}
            </Button>
          </div>
        </form>
      </Panel>

      {/* Dialog Quét Boarding Pass */}
      <BoardingPassScannerDialog
        open={showBoardingScanner}
        onClose={() => setShowBoardingScanner(false)}
        onApply={handleApplyBoardingPass}
      />

      {/* Dialog Đọc Hộ chiếu */}
      <PassportReaderDialog
        open={showPassportReader}
        onClose={() => setShowPassportReader(false)}
        onApply={handleApplyPassport}
      />
    </>
  );
}
