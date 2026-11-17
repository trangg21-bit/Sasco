import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ResetFilters, SearchButton, SearchInput } from "@/components/app/table-kit";
import { cn } from "@/lib/utils";
import { ComboSelect } from "./ComboSelect";
import { DateField } from "./DateField";
import type { Option, OptionValue } from "./types";

/* ───────────── Kiểu dữ liệu ───────────── */

export type FilterValues = Record<string, unknown>;
export type FilterType = "text" | "number" | "select" | "multiSelect" | "date" | "dateRange" | "numberRange" | "checkbox" | "time" | "custom";

export type FilterField = {
  /** Khóa giá trị gửi cho backend. Với dateRange / numberRange giá trị nằm ở `min<key>` và `max<key>` */
  key: string;
  label?: string;
  type: FilterType;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  defaultValue?: unknown;
  /** Class lưới cho ô này, vd "md:col-span-2" */
  className?: string;
  /** Ô bộ lọc nâng cao: chỉ hiện khi bật công tắc "Bộ lọc nâng cao" */
  isAdvanced?: boolean;
  /** select / multiSelect */
  options?: Option[];
  /** select: tải theo từ khóa (lazy / tìm kiếm phía server) */
  loadOptions?: (search: string) => Promise<Option[]>;
  searchable?: boolean;
  /** Mặc định cho phép xóa chọn khi không `required` */
  clearable?: boolean;
  /** number / numberRange */
  min?: number;
  max?: number;
  step?: number;
  /** date / dateRange: ISO yyyy-MM-dd */
  minDate?: string;
  maxDate?: string;
  /** Kiểm tra khi bấm Tìm kiếm */
  validation?: { minLength?: number; maxLength?: number; min?: number; max?: number; pattern?: string; errorMessage?: string };
  /** true: đổi giá trị không tự tìm kiếm */
  preventSearchOnChange?: boolean;
  onValueChange?: (value: unknown) => void;
  /** type "custom": tự vẽ ô nhập */
  render?: (ctx: { value: unknown; set: (v: unknown) => void; values: FilterValues }) => ReactNode;
};

export type FilterControl =
  | { type: "search"; label?: string }
  | { type: "reset"; label?: string; onClick?: () => void }
  | { type: "export"; label?: string; icon?: ReactNode; onClick: (values: FilterValues) => void; hide?: () => boolean; disabled?: () => boolean }
  | { type: "custom"; label?: string; icon?: ReactNode; tooltip?: string; primary?: boolean; onClick: (values: FilterValues) => void; hide?: () => boolean; disabled?: () => boolean };

export type FilterBarHandle = {
  getValues: () => FilterValues;
  setValue: (key: string, value: unknown) => void;
  reset: () => void;
  search: () => void;
};

export type FilterBarProps = {
  filters: FilterField[];
  /** Mặc định: [reset, search] */
  controls?: FilterControl[];
  /** Gọi khi bấm Tìm kiếm / Enter / (nếu autoSearch) đổi giá trị. Giá trị chuỗi đã được cắt khoảng trắng */
  onSearch: (values: FilterValues) => void;
  onValuesChange?: (values: FilterValues) => void;
  /** Tự tìm kiếm khi đổi bộ lọc: select / checkbox / date lọc ngay, ô chữ lọc sau khi ngừng gõ một lúc. Mặc định: true; đặt false để chỉ lọc khi bấm Tìm kiếm / Enter */
  autoSearch?: boolean;
  /**
   * "toolbar" (mặc định): một hàng gọn đặt trong Panel ngay trên bảng, không nhãn, ô tìm kiếm bo tròn, nút Tìm kiếm + Xóa lọc
   * (giống màn hình Xuất kho). "stacked": thẻ riêng, có nhãn, nút ở hàng dưới. "inline": thẻ riêng, nút cùng hàng.
   */
  variant?: "toolbar" | "stacked" | "inline";
  /** Số cột trên màn lớn (mặc định 4) */
  columns?: 2 | 3 | 4;
  advancedLabel?: { show: string; hide: string };
  className?: string;
  ref?: Ref<FilterBarHandle>;
};

/* ───────────── Tiện ích ───────────── */

const trimAll = (v: FilterValues): FilterValues =>
  Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" ? x.trim() : x]));

const initialValues = (filters: FilterField[]): FilterValues =>
  Object.fromEntries(filters.filter((f) => f.defaultValue !== undefined).map((f) => [f.key, f.defaultValue]));

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const isEmpty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

function validate(f: FilterField, values: FilterValues): string | null {
  const v = f.type === "dateRange" || f.type === "numberRange" ? (values[`min${cap(f.key)}`] ?? values[`max${cap(f.key)}`]) : values[f.key];
  const msg = f.validation?.errorMessage;
  if (f.required && isEmpty(v) && v !== false) return msg ?? `Vui lòng nhập ${f.label?.toLowerCase() ?? "giá trị"}`;
  if (isEmpty(v)) return null;
  const val = f.validation;
  if (typeof v === "string") {
    if (val?.minLength && v.length < val.minLength) return msg ?? `Tối thiểu ${val.minLength} ký tự`;
    if (val?.maxLength && v.length > val.maxLength) return msg ?? `Tối đa ${val.maxLength} ký tự`;
    if (val?.pattern && !new RegExp(val.pattern).test(v)) return msg ?? "Giá trị không hợp lệ";
  }
  if (f.type === "number" && typeof v === "number") {
    if (val?.min != null && v < val.min) return msg ?? `Giá trị tối thiểu ${val.min}`;
    if (val?.max != null && v > val.max) return msg ?? `Giá trị tối đa ${val.max}`;
  }
  return null;
}

/** Thời gian chờ sau lần gõ cuối trước khi tự lọc theo ô chữ. */
const TYPING_DEBOUNCE_MS = 400;

const numOrUndef = (s: string) => (s === "" ? undefined : Number(s));

/* ───────────── Component ───────────── */

/**
 * Thanh bộ lọc dùng chung cho các bảng (gộp table-filter và table-filter-custom).
 * Giá trị nằm trong component; lấy ra qua `onSearch(values)`. Dùng `ref` để đặt giá trị / xóa lọc từ bên ngoài.
 */
export function FilterBar({ filters, controls, onSearch, onValuesChange, autoSearch, variant = "toolbar", columns = 4, advancedLabel, className, ref }: FilterBarProps) {
  const [values, setValues] = useState<FilterValues>(() => initialValues(filters));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [applied, setApplied] = useState<FilterValues>(() => initialValues(filters));
  const auto = autoSearch ?? true;
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(typingTimer.current), []);

  const visible = useMemo(() => filters.filter((f) => !f.hidden && (!f.isAdvanced || showAdvanced)), [filters, showAdvanced]);
  const hasAdvanced = filters.some((f) => f.isAdvanced && !f.hidden);
  const list = controls ?? ((variant === "toolbar" ? [{ type: "search" }, { type: "reset" }] : [{ type: "reset" }, { type: "search" }]) as FilterControl[]);
  const dirty = JSON.stringify(trimAll(values)) !== JSON.stringify(applied);
  const hasApplied = JSON.stringify(applied) !== JSON.stringify(initialValues(filters));

  const commit = (next: FilterValues) => { setValues(next); onValuesChange?.(next); };

  const runSearch = (v: FilterValues) => {
    clearTimeout(typingTimer.current);
    const errs: Record<string, string> = {};
    filters.filter((f) => !f.hidden && (!f.isAdvanced || showAdvanced)).forEach((f) => { const e = validate(f, v); if (e) errs[f.key] = e; });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    const trimmed = trimAll(v);
    if (trimmed !== v) setValues(trimmed);
    setApplied(trimmed);
    onSearch(trimmed);
  };

  const reset = () => { const init = initialValues(filters); setErrors({}); commit(init); setApplied(init); onSearch(init); };

  useImperativeHandle(ref, () => ({
    getValues: () => values,
    setValue: (k, v) => commit({ ...values, [k]: v }),
    reset,
    search: () => runSearch(values),
  }));

  /** Đặt nhiều khóa một lúc; `live` = có tự tìm kiếm khi đổi hay không */
  const setKeys = (f: FilterField, patch: FilterValues, live: boolean) => {
    const next = { ...values, ...patch };
    commit(next);
    if (errors[f.key]) setErrors(({ [f.key]: _drop, ...rest }) => rest);
    f.onValueChange?.(f.type === "dateRange" || f.type === "numberRange" ? patch : Object.values(patch)[0]);
    if (!auto || f.preventSearchOnChange) return;
    if (live) runSearch(next);
    else {
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => runSearch(next), TYPING_DEBOUNCE_MS);
    }
  };

  const cell = (f: FilterField): ReactNode => {
    const id = `flt-${f.key}`;
    const v = values[f.key];
    const bad = !!errors[f.key];
    const minKey = `min${cap(f.key)}`, maxKey = `max${cap(f.key)}`;
    switch (f.type) {
      case "text":
        return (
          <div className="relative">
            <Input id={id} value={(v as string | undefined) ?? ""} disabled={f.disabled ?? false} aria-invalid={bad || undefined} placeholder={f.placeholder ?? (f.label ? `Nhập ${f.label.toLowerCase()}` : "")}
              onChange={(e) => setKeys(f, { [f.key]: e.target.value }, false)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); runSearch(values); } }}
              className={cn("bg-card pr-9", bad && "border-destructive")} />
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        );
      case "number":
        return (
          <Input id={id} type="number" value={(v as number | undefined) ?? ""} disabled={f.disabled ?? false} aria-invalid={bad || undefined} placeholder={f.placeholder ?? ""}
            {...(f.min != null ? { min: f.min } : {})} {...(f.max != null ? { max: f.max } : {})} step={f.step ?? "any"}
            onChange={(e) => setKeys(f, { [f.key]: numOrUndef(e.target.value) }, false)} onKeyDown={(e) => { if (e.key === "Enter") runSearch(values); }}
            className={cn("num bg-card", bad && "border-destructive")} />
        );
      case "select":
        return (
          <ComboSelect id={id} value={v as OptionValue | null | undefined} onChange={(x) => setKeys(f, { [f.key]: x ?? undefined }, true)}
            options={f.options} loadOptions={f.loadOptions} searchable={f.searchable} clearable={f.clearable ?? !f.required} disabled={f.disabled} invalid={bad}
            placeholder={f.placeholder ?? "Tất cả"} />
        );
      case "multiSelect":
        return (
          <ComboSelect multiple id={id} value={(v as OptionValue[] | undefined) ?? []} onChange={(x) => setKeys(f, { [f.key]: x }, true)}
            options={f.options} searchable={f.searchable} clearable={f.clearable ?? !f.required} disabled={f.disabled} invalid={bad}
            placeholder={f.placeholder ?? "Tất cả"} />
        );
      case "date":
        return <DateField id={id} value={v as string | undefined} onChange={(x) => setKeys(f, { [f.key]: x ?? undefined }, true)} min={f.minDate} max={f.maxDate} disabled={f.disabled} invalid={bad} clearable={!f.required} placeholder={f.placeholder ?? (variant === "toolbar" ? f.label : undefined)} />;
      case "dateRange": {
        const from = values[minKey] as string | undefined, to = values[maxKey] as string | undefined;
        return (
          <div className="grid grid-cols-2 gap-2">
            <DateField value={from} placeholder="Từ ngày" min={f.minDate} max={to ?? f.maxDate} disabled={f.disabled} invalid={bad} onChange={(x) => setKeys(f, { [minKey]: x ?? undefined }, true)} />
            <DateField value={to} placeholder="Đến ngày" min={from ?? f.minDate} max={f.maxDate} disabled={f.disabled} invalid={bad} onChange={(x) => setKeys(f, { [maxKey]: x ?? undefined }, true)} />
          </div>
        );
      }
      case "numberRange": {
        const lo = values[minKey] as number | undefined, hi = values[maxKey] as number | undefined;
        return (
          <div className="grid grid-cols-2 gap-2">
            <Input type="number" aria-label={`${f.label ?? f.key} từ`} placeholder="Từ" value={lo ?? ""} disabled={f.disabled ?? false} {...(f.min != null ? { min: f.min } : {})} {...(hi != null ? { max: hi } : f.max != null ? { max: f.max } : {})}
              onChange={(e) => setKeys(f, { [minKey]: numOrUndef(e.target.value) }, false)} onKeyDown={(e) => { if (e.key === "Enter") runSearch(values); }} className="num bg-card" />
            <Input type="number" aria-label={`${f.label ?? f.key} đến`} placeholder="Đến" value={hi ?? ""} disabled={f.disabled ?? false} {...(lo != null ? { min: lo } : f.min != null ? { min: f.min } : {})} {...(f.max != null ? { max: f.max } : {})}
              onChange={(e) => setKeys(f, { [maxKey]: numOrUndef(e.target.value) }, false)} onKeyDown={(e) => { if (e.key === "Enter") runSearch(values); }} className="num bg-card" />
          </div>
        );
      }
      case "time":
        return <Input id={id} type="time" value={(v as string | undefined) ?? ""} disabled={f.disabled ?? false} onChange={(e) => setKeys(f, { [f.key]: e.target.value || undefined }, true)} className="num bg-card" />;
      case "checkbox":
        return (
          <label className="flex h-10 cursor-pointer items-center gap-2 text-sm">
            <Checkbox id={id} checked={!!v} disabled={f.disabled ?? false} onCheckedChange={(c) => setKeys(f, { [f.key]: c === true }, true)} />
            {f.label}
          </label>
        );
      case "custom":
        return f.render?.({ value: v, set: (x) => setKeys(f, { [f.key]: x }, true), values }) ?? null;
    }
  };

  /** Ô lọc dạng thanh công cụ: không nhãn, nhãn thành placeholder ("Tất cả …"). */
  const toolbarCell = (f: FilterField): ReactNode => {
    const v = values[f.key];
    const bad = !!errors[f.key];
    switch (f.type) {
      case "text":
        return (
          <SearchInput key={f.key} {...(f.label ? { label: f.label } : {})} {...(f.className ? { className: f.className } : {})} value={(v as string | undefined) ?? ""}
            placeholder={f.placeholder ?? (f.label ? `Nhập ${f.label.toLowerCase()}` : "")}
            onChange={(x) => setKeys(f, { [f.key]: x }, false)} onEnter={() => runSearch(values)} />
        );
      case "select":
      case "multiSelect": {
        const placeholder = f.placeholder ?? (f.label ? `Tất cả ${f.label.toLowerCase()}` : "Tất cả");
        const shared = { highlight: true, options: f.options, searchable: f.searchable, clearable: f.clearable ?? !f.required, disabled: f.disabled, invalid: bad, placeholder, className: cn("w-48", f.className) };
        return f.type === "select"
          ? <ComboSelect key={f.key} {...shared} loadOptions={f.loadOptions} value={v as OptionValue | null | undefined} onChange={(x) => setKeys(f, { [f.key]: x ?? undefined }, true)} />
          : <ComboSelect key={f.key} {...shared} multiple value={(v as OptionValue[] | undefined) ?? []} onChange={(x) => setKeys(f, { [f.key]: x }, true)} />;
      }
      default: {
        const width = f.type === "dateRange" ? "w-80" : f.type === "numberRange" ? "w-64" : f.type === "custom" || f.type === "checkbox" ? "" : "w-44";
        return <div key={f.key} className={cn(width, f.className)}>{cell(f)}</div>;
      }
    }
  };

  const controlsView = (
    <div className={cn("flex flex-wrap items-center justify-end gap-2", variant === "inline" && "lg:ml-auto")}>
      {hasAdvanced && (
        <label className="mr-1 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={showAdvanced} onCheckedChange={setShowAdvanced} aria-label="Bộ lọc nâng cao" />
          {showAdvanced ? (advancedLabel?.hide ?? "Ẩn bộ lọc nâng cao") : (advancedLabel?.show ?? "Bộ lọc nâng cao")}
        </label>
      )}
      {list.map((c, i) => {
        if (c.type === "reset") {
          return (
            <Button key={i} type="button" variant="outline" size={c.label ? "default" : "icon"} onClick={() => { reset(); c.onClick?.(); }} aria-label={c.label ?? "Xóa lọc"} title={c.label ?? "Xóa lọc"}
              className={cn(!c.label && "group size-10 shrink-0 text-muted-foreground hover:border-primary/40 hover:bg-primary-soft hover:text-primary [&_svg]:transition-transform [&_svg]:duration-300 hover:[&_svg]:-rotate-180")}>
              <RotateCcw />{c.label}
            </Button>
          );
        }
        if (c.type === "search") return <Button key={i} type="button" onClick={() => runSearch(values)}><Search />{c.label ?? "Tìm kiếm"}</Button>;
        if (c.hide?.()) return null;
        if (c.type === "export") return <Button key={i} type="button" variant="outline" disabled={c.disabled?.() ?? false} onClick={() => c.onClick(trimAll(values))}>{c.icon}{c.label ?? "Xuất Excel"}</Button>;
        return <Button key={i} type="button" variant={c.primary ? "default" : "outline"} title={c.tooltip ?? ""} disabled={c.disabled?.() ?? false} onClick={() => c.onClick(trimAll(values))}>{c.icon}{c.label}</Button>;
      })}
    </div>
  );

  if (variant === "toolbar") {
    const messages = visible.map((f) => errors[f.key]).filter(Boolean);
    return (
      <div className={cn("border-b border-slate-200/70 bg-slate-50/40", className)}>
        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5">
          {visible.map(toolbarCell)}
          {hasAdvanced && (
            <label className="mx-1 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <Switch checked={showAdvanced} onCheckedChange={setShowAdvanced} aria-label="Bộ lọc nâng cao" />
              {showAdvanced ? (advancedLabel?.hide ?? "Ẩn bộ lọc nâng cao") : (advancedLabel?.show ?? "Bộ lọc nâng cao")}
            </label>
          )}
          {list.map((c, i) => {
            if (c.type === "search") return <SearchButton key={i} onClick={() => runSearch(values)} />;
            if (c.type === "reset") return <ResetFilters key={i} onClick={() => { reset(); c.onClick?.(); }} disabled={!hasApplied && !dirty} />;
            if (c.hide?.()) return null;
            if (c.type === "export") return <Button key={i} type="button" variant="outline" className="ml-auto" disabled={c.disabled?.() ?? false} onClick={() => c.onClick(trimAll(values))}>{c.icon}{c.label ?? "Xuất Excel"}</Button>;
            return <Button key={i} type="button" variant={c.primary ? "default" : "outline"} title={c.tooltip ?? ""} disabled={c.disabled?.() ?? false} onClick={() => c.onClick(trimAll(values))}>{c.icon}{c.label}</Button>;
          })}
        </div>
        {messages.length > 0 && <div className="space-y-0.5 px-5 pb-3">{messages.map((m, i) => <p key={i} role="alert" className="text-xs text-destructive">{m}</p>)}</div>}
      </div>
    );
  }

  const gridCols = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" }[columns];

  return (
    <div className={cn("rounded-2xl bg-card p-5 shadow-card", variant === "inline" && "lg:flex lg:items-end lg:gap-4", className)}>
      <div className={cn("grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2", gridCols, variant === "inline" && "lg:flex-1")}>
        {visible.map((f) => (
          <div key={f.key} className={cn("min-w-0 space-y-1.5", f.className)}>
            {f.type !== "checkbox" && f.label && (
              <Label htmlFor={`flt-${f.key}`} className="text-xs font-medium text-muted-foreground">
                {f.label}{f.required && <span className="ml-0.5 text-destructive">*</span>}
              </Label>
            )}
            {cell(f)}
            {errors[f.key] && <p role="alert" className="text-xs text-destructive">{errors[f.key]}</p>}
          </div>
        ))}
      </div>
      <div className={cn(variant === "stacked" ? "mt-4" : "mt-4 lg:mt-0")}>{controlsView}</div>
    </div>
  );
}
