import { format } from "date-fns";
import { DateField } from "@/components/common";
import { FilterSelect } from "@/components/app/table-kit";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PERIOD_MODE_LABEL } from "@/constants/dashboard.constants";
import { monthChoices, Period, PeriodMode, yearChoices } from "@/lib/dashboard-period";

const ALL = "all";
const TRIGGER = "h-9 bg-card text-xs border-primary/40 text-primary";

function SmallSelect({
  value,
  onChange,
  options,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={`${TRIGGER} ${className}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-xs">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Chọn khoảng thời gian: 7 (mặc định) / 14 ngày gần nhất, theo tháng, theo năm hoặc từ ngày đến ngày. */
export function PeriodFilter({
  value,
  onChange,
}: {
  value: Period;
  onChange: (p: Period) => void;
}) {
  const patch = (p: Partial<Period>) => onChange({ ...value, ...p });
  const years = yearChoices();
  const showYear = value.mode === PeriodMode.Month || value.mode === PeriodMode.Year;
  const months = monthChoices(value.year);
  // Mục mặc định (7 ngày) nằm đầu danh sách, các mục còn lại theo thứ tự enum
  const modes = Object.values(PeriodMode).filter((m) => m !== PeriodMode.Last7Days);
  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <>
      <FilterSelect
        value={value.mode === PeriodMode.Last7Days ? ALL : value.mode}
        onChange={(v) => patch({ mode: v === ALL ? PeriodMode.Last7Days : (v as PeriodMode) })}
        options={modes.map((m) => ({ value: m, label: PERIOD_MODE_LABEL[m] }))}
        allLabel={PERIOD_MODE_LABEL[PeriodMode.Last7Days]}
        className="w-44"
      />
      {value.mode === PeriodMode.Month && (
        <SmallSelect
          value={String(Math.min(value.month, months.length))}
          onChange={(v) => patch({ month: Number(v) })}
          options={months.map((m) => ({ value: String(m), label: `Tháng ${m}` }))}
          className="w-28"
        />
      )}
      {showYear && (
        <SmallSelect
          value={String(value.year)}
          onChange={(v) => {
            const year = Number(v);
            patch({ year, month: Math.min(value.month, monthChoices(year).length) });
          }}
          options={years.map((y) => ({ value: String(y), label: `Năm ${y}` }))}
          className="w-28"
        />
      )}
      {value.mode === PeriodMode.Custom && (
        <>
          <DateField
            value={value.from}
            onChange={(v) => patch({ from: v })}
            placeholder="Từ ngày"
            max={value.to ?? today}
            clearable={false}
            className="w-36 [&_button]:h-9 [&_button]:text-xs"
          />
          <DateField
            value={value.to}
            onChange={(v) => patch({ to: v })}
            placeholder="Đến ngày"
            {...(value.from ? { min: value.from } : {})}
            max={today}
            clearable={false}
            className="w-36 [&_button]:h-9 [&_button]:text-xs"
          />
        </>
      )}
    </>
  );
}
