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
  UserRound,
  Plane,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel } from "@/components/app/PageHeader";
import { DateField, displayDate } from "@/components/common/DateField";
import { PosPassengerType, type SalesOrderView } from "@/lib/admin-api";
import { BoardingPassScannerDialog, type ParsedBoardingPass } from "./BoardingPassScannerDialog";
import { PassportReaderDialog, type ParsedPassport } from "./PassportReaderDialog";

interface PassengerFormProps {
  order: SalesOrderView | null;
  warehouseId: string;
  loading: boolean;
  onSubmit: (data: Record<string, unknown>) => void;
}

const PASSENGER_TYPE_LABEL: Record<string, string> = {
  [PosPassengerType.Departure]: "Xuất cảnh",
  [PosPassengerType.Transit]: "Quá cảnh",
  [PosPassengerType.Arrival]: "Nhập cảnh",
};

interface PassengerPreset {
  passengerName: string;
  passportNumber: string;
  passportExpiry: string;
  nationality: string;
  dateOfBirth: string;
  passengerType: string;
  flightNumber: string;
  flightDestination: string;
}

const PRESET_GD1: PassengerPreset = {
  passengerName: "NGUYEN VAN ANH",
  passportNumber: "B1234567",
  passportExpiry: "2028-12-30",
  nationality: "Việt Nam",
  dateOfBirth: "1988-05-12",
  passengerType: PosPassengerType.Departure,
  flightNumber: "VN123",
  flightDestination: "Tokyo Narita (NRT)",
};

const PRESET_GD2: PassengerPreset = {
  passengerName: "TRAN THI BICH",
  passportNumber: "C9876543",
  passportExpiry: "2029-08-20",
  nationality: "Việt Nam",
  dateOfBirth: "1992-10-18",
  passengerType: PosPassengerType.Transit,
  flightNumber: "VN456",
  flightDestination: "Seoul Incheon (ICN)",
};

/** Tính tuổi chính xác theo ngày sinh định dạng `YYYY-MM-DD`. */
function calculateAge(dobIso: string | null | undefined): number | null {
  if (!dobIso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dobIso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const now = new Date();
  let age = now.getFullYear() - year;
  const currentMonth = now.getMonth() + 1;
  if (currentMonth < month || (currentMonth === month && now.getDate() < day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function PassengerForm({ order, warehouseId, loading, onSubmit }: PassengerFormProps) {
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

  const applyPreset = (preset: PassengerPreset) => {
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
    const age = calculateAge(order.dateOfBirth);

    const isDepartureOrTransit =
      order.passengerType === PosPassengerType.Departure ||
      order.passengerType === PosPassengerType.Transit;
    const isArrival = order.passengerType === PosPassengerType.Arrival;
    const isUnder18 = age !== null && age < 18;

    const passengerTypeLabel = order.passengerType
      ? PASSENGER_TYPE_LABEL[order.passengerType]
      : undefined;

    return (
      <section
        aria-label="Thông tin khách hàng"
        className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
      >
        <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-4 pb-2.5 pt-3.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <UserRound className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-muted-foreground">Thông tin khách hàng</p>
            <h2 className="mt-0.5 break-words text-base font-semibold leading-snug">
              {order.passengerName || "Chưa có tên khách"}
            </h2>
          </div>
          {passengerTypeLabel && (
            <span className="rounded-full border border-primary/15 bg-primary/5 px-2 py-0.5 text-[11px] font-semibold text-primary">
              {passengerTypeLabel}
            </span>
          )}
        </header>

        <div className="space-y-3 px-4 pb-4">
          <div className="flex items-center gap-2.5 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2">
            <Plane className="size-3.5 shrink-0 text-primary" />
            <div className="shrink-0">
              <p className="text-[11px] text-muted-foreground">Chuyến bay</p>
              <p className="font-mono text-xs font-semibold">{order.flightNumber || "—"}</p>
            </div>
            {order.flightDestination && (
              <div className="min-w-0 border-l border-primary/15 pl-2.5">
                <p className="text-[11px] text-muted-foreground">Điểm đến</p>
                <p className="break-words text-xs font-medium">{order.flightDestination}</p>
              </div>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div>
              <dt className="text-[11px] text-muted-foreground">Số hộ chiếu</dt>
              <dd className="mt-0.5 break-words font-mono font-medium">
                {order.passportNumber || "Chưa có"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Hạn hộ chiếu</dt>
              <dd
                className={
                  isExpired ? "mt-0.5 font-semibold text-destructive" : "mt-0.5 font-medium"
                }
              >
                {order.passportExpiry ? displayDate(order.passportExpiry) : "Không xác định"}
                {isExpired && " · Hết hạn"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Ngày sinh</dt>
              <dd className="mt-0.5 font-medium">
                {order.dateOfBirth ? displayDate(order.dateOfBirth) : "Chưa có"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Tuổi</dt>
              <dd
                className={isUnder18 ? "mt-0.5 font-semibold text-amber-700" : "mt-0.5 font-medium"}
              >
                {age !== null
                  ? `${age} tuổi${isUnder18 ? " · Dưới 18 tuổi" : ""}`
                  : "Không xác định"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Quốc tịch</dt>
              <dd className="mt-0.5 break-words font-medium">{order.nationality || "Chưa có"}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Thu ngân</dt>
              <dd className="mt-0.5 break-words font-medium">{order.cashierName}</dd>
            </div>
          </dl>

          {isUnder18 && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-[11px] font-medium text-amber-950">
              <AlertTriangle className="size-3.5 shrink-0" /> Khách dưới 18 tuổi. Không bán rượu hoặc
              thuốc lá.
            </p>
          )}
          {isDepartureOrTransit && (
            <div className="space-y-1.5 rounded-lg border border-border p-2.5 text-[11px] leading-snug">
              <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="size-3.5 shrink-0" /> Đủ điều kiện mua hàng miễn thuế
              </p>
              <p className="pl-5 text-muted-foreground">
                Không giới hạn số lượng và trị giá hàng hóa bán tại quầy.
              </p>
              <p className="flex items-start gap-1.5 border-t border-border pt-1.5 text-amber-800 dark:text-amber-300">
                <Megaphone className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Nhắc khách kiểm tra quy định và hạn mức hải quan tại{" "}
                  <strong>{order.flightDestination || "nước đến"}</strong>.
                </span>
              </p>
            </div>
          )}
          {isArrival && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-[11px] leading-snug text-amber-950">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <strong>Áp dụng định mức nhập cảnh.</strong> Hàng hóa áp dụng định mức hành lý miễn
                thuế theo Nghị định 134/2016/NĐ-CP của Hải quan Việt Nam.
              </span>
            </p>
          )}
        </div>
      </section>
    );
  }

  return (
    <>
      <Panel
        title={
          <span onClick={handleSecretTitleClick} className="cursor-default select-none">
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
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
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
            <div className="space-y-1.5">
              <Label htmlFor="psg-nationality" className="text-xs">
                Quốc tịch
              </Label>
              <Input
                id="psg-nationality"
                placeholder="VD: Việt Nam"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="psg-dob" className="text-xs">
                Ngày sinh (tính tuổi)
              </Label>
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
