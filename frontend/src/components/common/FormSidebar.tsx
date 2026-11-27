import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Eye, EyeOff, FileText, Loader2, Plus, Save, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DataTable, Th } from "@/components/app/table-kit";
import { cn } from "@/lib/utils";
import { ComboSelect } from "./ComboSelect";
import { MoneyInput } from "./MoneyInput";
import { DateField } from "./DateField";
import { GRID_CLASS, gridItemProps, sortByLayout } from "./layout";
import type { FieldLayout, Option, OptionValue } from "./types";

/* ───────────── Kiểu dữ liệu ───────────── */

export type FormValues = Record<string, unknown>;
export type FormFieldType =
  | "text" | "email" | "password" | "number" | "money" | "textarea" | "select" | "multiselect" | "radio" | "checkbox"
  | "date" | "datetime" | "time" | "file" | "array" | "tabs" | "title" | "template";

export type FormTab = { key: string; label: string; fields: FormField[] };

export type FormField = {
  key: string;
  label?: string;
  type: FormFieldType;
  required?: boolean | ((values: FormValues) => boolean);
  disabled?: boolean | ((values: FormValues) => boolean);
  hidden?: boolean | ((values: FormValues) => boolean);
  /** Bí danh tương thích cho `hidden` */
  hide?: boolean | ((values: FormValues) => boolean);
  placeholder?: string;
  /** Dòng mô tả nhỏ dưới ô nhập */
  description?: string;
  defaultValue?: unknown;
  /** Tự động chuyển thành chữ in hoa và chuẩn hóa bỏ dấu tiếng Việt (thích hợp cho các trường mã) */
  uppercase?: boolean;
  layout?: FieldLayout;
  /** select / multiselect / radio */
  options?: Option[] | ((values: FormValues) => Option[]);
  /** Bắt sự kiện khi giá trị ô thay đổi */
  onChange?: (value: unknown, ctx: { setValue: (key: string, v: unknown) => void; values: FormValues }) => void;
  /** select: tải theo từ khóa (lazy / tìm kiếm phía server) */
  loadOptions?: (search: string) => Promise<Option[]>;
  searchable?: boolean;
  /** textarea */
  rows?: number;
  /** checkbox: chữ cạnh ô tích (mặc định dùng label) */
  checkboxText?: string;
  validation?: {
    minLength?: number; maxLength?: number; min?: number; max?: number; pattern?: string; errorMessage?: string;
    /** Trả về thông báo lỗi, boolean false nếu lỗi, hoặc null/undefined/true nếu hợp lệ */
    custom?: (value: unknown, values: FormValues) => string | boolean | null | undefined;
  };
  fileConfig?: { accept?: string; maxSize?: number; multiple?: boolean };
  arrayConfig?: {
    fields: FormField[]; minItems?: number; maxItems?: number; defaultItem?: FormValues; addLabel?: string; itemLabel?: string;
    /** "table": mỗi dòng là một hàng của bảng (vd. chi tiết hàng hóa). Mặc định: thẻ + lưới field */
    variant?: "table";
    /** Dòng thỏa điều kiện này bị bỏ qua khi kiểm tra và không có trong kết quả (vd. dòng chưa chọn mã hàng) */
    ignoreRow?: (item: FormValues) => boolean;
    /** variant "table": hàng tổng cộng — hàm tính giá trị hiển thị theo key cột */
    totals?: Record<string, (rows: FormValues[]) => ReactNode>;
    totalLabel?: string;
    /** variant "table": nút bổ sung cạnh "Thêm dòng" (vd. Import Excel); nhận danh sách dòng hiện tại và hàm thay toàn bộ danh sách */
    toolbar?: (ctx: { rows: FormValues[]; setRows: (rows: FormValues[]) => void }) => ReactNode;
  };
  /**
   * Trong bảng (array variant "table"): độ rộng mặc định (cũng là tối thiểu, ô không bao giờ nhỏ hơn) và căn lề cột.
   * Ô text / số tự giãn theo độ dài nội dung, tối đa `maxWidth` (mặc định `24rem`).
   */
  width?: string;
  maxWidth?: string;
  align?: "left" | "right";
  /** type "tabs": các tab con */
  tabs?: FormTab[];
  /** type "template": tự vẽ ô nhập */
  render?: (ctx: { value: unknown; set: (v: unknown) => void; values: FormValues; error?: string | undefined }) => ReactNode;
};

export type FormConfig = {
  title: string;
  /** Tiêu đề khi `isEdit` */
  editTitle?: string;
  description?: string;
  isEdit?: boolean;
  /** Dữ liệu ban đầu (chỉnh sửa) */
  data?: FormValues;
  fields: FormField[];
  /** Số cột lưới (1-12) cho field không khai báo layout. Mặc định 12 (FormSidebar) / 4 = 3 cột (FormDialog) */
  defaultColumns?: number;
  /** Chia form thành các tab ở cấp cao nhất */
  tabs?: FormTab[];
  submitLabel?: string;
  cancelLabel?: string;
  /** Nội dung chèn cạnh nút ở chân form */
  extraFooter?: ReactNode;
  /** Nội dung chèn sau các field */
  afterFields?: ReactNode;
};

export type FormSidebarProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: FormConfig;
  saving?: boolean;
  side?: "right" | "left";
  width?: "md" | "lg" | "xl";
  /** Nhận giá trị đã kiểm tra hợp lệ (field ẩn bị loại, chuỗi đã cắt khoảng trắng) */
  onSave: (values: FormValues) => void;
  onCancel?: () => void;
  className?: string;
};

const WIDTH = { md: "sm:max-w-md", lg: "sm:max-w-lg", xl: "sm:max-w-2xl" } as const;

/* ───────────── Logic giá trị / kiểm tra ───────────── */

const resolve = <T extends boolean | ((v: FormValues) => boolean) | undefined>(x: T, values: FormValues) => (typeof x === "function" ? x(values) : !!x);
const isFieldHidden = (f: FormField, values: FormValues): boolean => resolve(f.hidden ?? f.hide, values);
const isFieldRequired = (f: FormField, values: FormValues): boolean => resolve(f.required, values);
const isFieldDisabled = (f: FormField, values: FormValues): boolean => resolve(f.disabled, values);

/** Gom field "lá" (có giá trị) từ danh sách field, đi xuyên qua tabs */
export function flattenFields(fields: FormField[], tabs?: FormTab[]): FormField[] {
  const out: FormField[] = [];
  const walk = (fs: FormField[]) => fs.forEach((f) => {
    if (f.type === "tabs") f.tabs?.forEach((t) => walk(t.fields));
    else if (f.type !== "title") out.push(f);
  });
  walk(fields);
  tabs?.forEach((t) => walk(t.fields));
  return out;
}

const blankFor = (f: FormField): unknown => {
  if (f.defaultValue !== undefined) return f.defaultValue;
  switch (f.type) {
    case "checkbox": return false;
    case "number":
    case "money": return null;
    case "multiselect": return [];
    case "file": return f.fileConfig?.multiple ? [] : null;
    case "array": return Array.from({ length: f.arrayConfig?.minItems ?? 0 }, () => ({ ...(f.arrayConfig?.defaultItem ?? {}) }));
    default: return "";
  }
};

export function initialFormValues(config: Pick<FormConfig, "fields" | "tabs" | "data">): FormValues {
  const out: FormValues = {};
  flattenFields(config.fields, config.tabs).forEach((f) => { out[f.key] = config.data && f.key in config.data ? config.data[f.key] : blankFor(f); });
  return out;
}

const isEmpty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateField(f: FormField, value: unknown, values: FormValues): string | null {
  const val = f.validation;
  const label = f.label ?? f.key;
  const req = isFieldRequired(f, values);
  if (f.type === "checkbox") {
    if (req && value !== true) return val?.errorMessage ?? `Vui lòng xác nhận ${label.toLowerCase()}`;
    const customRes = val?.custom?.(value, values);
    if (typeof customRes === "string" && customRes.length > 0) return customRes;
    if (customRes === false) return val?.errorMessage ?? `Giá trị không hợp lệ`;
    return null;
  }
  if (req && isEmpty(value)) return val?.errorMessage ?? `Vui lòng nhập ${label.toLowerCase()}`;
  if (f.type === "array") {
    const n = Array.isArray(value) ? value.length : 0;
    const a = f.arrayConfig;
    if (a?.minItems && n < a.minItems) return `Cần tối thiểu ${a.minItems} dòng`;
    if (a?.maxItems && n > a.maxItems) return `Tối đa ${a.maxItems} dòng`;
  }
  if (!isEmpty(value)) {
    if (typeof value === "string") {
      if (f.type === "email" && !EMAIL.test(value)) return "Email không hợp lệ";
      if (val?.minLength && value.length < val.minLength) return `Tối thiểu ${val.minLength} ký tự`;
      if (val?.maxLength && value.length > val.maxLength) return `Tối đa ${val.maxLength} ký tự`;
      if (val?.pattern && !new RegExp(val.pattern).test(value)) return val.errorMessage ?? "Giá trị không hợp lệ";
    }
    if (typeof value === "number") {
      if (val?.min != null && value < val.min) return `Giá trị tối thiểu ${val.min}`;
      if (val?.max != null && value > val.max) return `Giá trị tối đa ${val.max}`;
    }
  }
  if (val?.custom) {
    const res = val.custom(value, values);
    if (typeof res === "string" && res.length > 0) return res;
    if (res === false) return val.errorMessage ?? "Giá trị không hợp lệ";
  }
  return null;
}

const keptRows = (f: FormField, v: unknown): unknown =>
  Array.isArray(v) && f.arrayConfig?.ignoreRow ? v.filter((it) => !f.arrayConfig?.ignoreRow?.(it as FormValues)) : v;

/** Kiểm tra toàn bộ; trả về map lỗi theo khóa (field con của array: `key.index.childKey`) */
export function validateForm(fields: FormField[], values: FormValues, tabs?: FormTab[]): Record<string, string> {
  const errs: Record<string, string> = {};
  flattenFields(fields, tabs).forEach((f) => {
    if (isFieldHidden(f, values)) return;
    const e = validateField(f, f.type === "array" ? keptRows(f, values[f.key]) : values[f.key], values);
    if (e) errs[f.key] = e;
    if (f.type === "array" && Array.isArray(values[f.key])) {
      (values[f.key] as FormValues[]).forEach((item, i) => {
        if (f.arrayConfig?.ignoreRow?.(item)) return;
        f.arrayConfig?.fields.forEach((c) => {
          if (isFieldHidden(c, item)) return;
          const ce = validateField(c, item[c.key], item);
          if (ce) errs[`${f.key}.${i}.${c.key}`] = ce;
        });
      });
    }
  });
  return errs;
}

const cleanValue = (v: unknown): unknown => (typeof v === "string" ? v.trim() : v);
export function collect(fields: FormField[], values: FormValues, tabs?: FormTab[]): FormValues {
  const out: FormValues = {};
  flattenFields(fields, tabs).forEach((f) => {
    if (isFieldHidden(f, values)) return;
    const v = f.type === "array" ? keptRows(f, values[f.key]) : values[f.key];
    out[f.key] = f.type === "array" && Array.isArray(v)
      ? v.map((item: FormValues) => Object.fromEntries(Object.entries(item).map(([k, x]) => [k, cleanValue(x)])))
      : cleanValue(v);
  });
  return out;
}

/* ───────────── Ô nhập ───────────── */

function PasswordInput({ id, value, onChange, invalid, placeholder, disabled }: { id: string; value: string; onChange: (v: string) => void; invalid: boolean; placeholder?: string | undefined; disabled: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} value={value} disabled={disabled} aria-invalid={invalid || undefined} placeholder={placeholder ?? ""} autoComplete="new-password"
        onChange={(e) => onChange(e.target.value)} className={cn("bg-card pr-10", invalid && "border-destructive")} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

type FileItem = File | string;
const fileName = (f: FileItem) => (typeof f === "string" ? decodeURIComponent(f.split("?")[0]?.split("/").pop() ?? f) : f.name);
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

function FileInput({ field, value, onChange, invalid, disabled }: { field: FormField; value: unknown; onChange: (v: unknown) => void; invalid: boolean; disabled: boolean }) {
  const cfg = field.fileConfig;
  const multiple = !!cfg?.multiple;
  const maxSize = cfg?.maxSize ?? 5 * 1024 * 1024;
  const accept = cfg?.accept ?? ".jpg,.jpeg,.png,.gif,.pdf";
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const items: FileItem[] = multiple ? ((value as FileItem[] | undefined) ?? []) : value ? [value as FileItem] : [];

  const accepts = (f: File) => accept.split(",").map((s) => s.trim().toLowerCase()).some((a) =>
    a.startsWith(".") ? f.name.toLowerCase().endsWith(a) : a.endsWith("/*") ? f.type.startsWith(a.slice(0, -1)) : f.type === a);

  const pick = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const picked = Array.from(list);
    const bad = picked.find((f) => f.size > maxSize) ? `Tệp vượt quá ${fmtSize(maxSize)}` : picked.find((f) => !accepts(f)) ? `Chỉ chấp nhận: ${accept}` : null;
    setErr(bad);
    if (bad) return;
    onChange(multiple ? [...items, ...picked] : picked[0]);
    if (inputRef.current) inputRef.current.value = "";
  };
  const remove = (i: number) => onChange(multiple ? items.filter((_, j) => j !== i) : null);

  return (
    <div className="space-y-2">
      <input ref={inputRef} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => pick(e.target.files)} />
      <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()} aria-invalid={invalid || undefined}
        className={cn("flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-muted/40 px-3 py-4 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary disabled:cursor-not-allowed disabled:opacity-50", invalid && "border-destructive")}>
        <Upload className="size-4" />{multiple ? "Chọn tệp" : items.length ? "Đổi tệp" : "Chọn tệp"}
        <span className="text-xs">(tối đa {fmtSize(maxSize)})</span>
      </button>
      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((f, i) => (
            <li key={`${fileName(f)}-${i}`} className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{fileName(f)}</span>
              {typeof f !== "string" && <span className="num text-xs text-muted-foreground">{fmtSize(f.size)}</span>}
              <button type="button" onClick={() => remove(i)} aria-label={`Xóa ${fileName(f)}`} className="rounded p-0.5 text-muted-foreground hover:text-destructive"><X className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

/** Ô nhập trong bảng: rộng tối thiểu `width`, giãn theo nội dung (`field-sizing: content`) tới `maxWidth`. */
const isFullWidth = (f: FormField) => f.width === "100%" || f.width === "full";
const fitStyle = (f: FormField): CSSProperties => {
  if (isFullWidth(f)) return { width: "100%" };
  return { ...(f.width ? { minWidth: f.width } : {}), maxWidth: f.maxWidth ?? "24rem" };
};
const FIT_CLASS = "field-sizing-content w-fit";
/** Độ rộng cột trong bảng khi field không khai báo `width`. */
const DEFAULT_COLUMN_WIDTH = "8rem";
/** Cột STT (4rem) + cột nút xóa (3.5rem). */
const STT_AND_ACTION_WIDTH = "7.5rem";
/** Khoảng đệm ngang hai bên mỗi ô (`px-2.5` × 2). */
const CELL_PADDING_REM = 1.25;

function FieldControl({ field, value, set, error, values, id, compact = false }: { field: FormField; value: unknown; set: (v: unknown) => void; error?: string | undefined; values: FormValues; id: string; compact?: boolean }) {
  const disabled = isFieldDisabled(field, values);
  const invalid = !!error;
  const isReq = isFieldRequired(field, values);
  const h = compact ? "h-8" : "";
  const size = compact ? "sm" : "md";
  const isFull = isFullWidth(field);
  switch (field.type) {
    case "text":
    case "email": {
      const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let val = e.target.value;
        if (field.uppercase) {
          val = val
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .replace(/Đ/g, "D")
            .toUpperCase();
        }
        set(val);
      };
      return (
        <Input
          id={id}
          type={field.type}
          value={(value as string) ?? ""}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          placeholder={field.placeholder ?? ""}
          onChange={handleTextChange}
          {...(field.validation?.maxLength ? { maxLength: field.validation.maxLength } : {})}
          {...(compact ? { style: fitStyle(field) } : {})}
          className={cn(
            "bg-card",
            field.uppercase && "font-mono uppercase",
            h,
            compact && (isFull ? "w-full" : FIT_CLASS),
            invalid && "border-destructive",
          )}
        />
      );
    }
    case "password":
      return <PasswordInput id={id} value={(value as string) ?? ""} disabled={disabled} invalid={invalid} placeholder={field.placeholder} onChange={set} />;
    case "number":
      return <Input id={id} type="number" value={(value as number | null) ?? ""} disabled={disabled} aria-invalid={invalid || undefined} placeholder={field.placeholder ?? ""} step="any"
        {...(field.validation?.min != null ? { min: field.validation.min } : {})} {...(field.validation?.max != null ? { max: field.validation.max } : {})}
        {...(compact ? { style: fitStyle(field) } : {})}
        // Số không có maxLength: chặn gõ quá số chữ số của giá trị lớn nhất
        onChange={(e) => {
          const max = field.validation?.max;
          const integerDigits = (e.target.value.split(".")[0] ?? "").replace(/[^0-9]/g, "");
          if (max != null && integerDigits.length > String(Math.trunc(max)).length) return;
          set(e.target.value === "" ? null : Number(e.target.value));
        }}
        className={cn("num bg-card", h, compact && [isFull ? "w-full" : FIT_CLASS, "text-right"], invalid && "border-destructive")} />;
    case "money":
      return <MoneyInput id={id} value={value as number | null | undefined} onChange={set} disabled={disabled} invalid={invalid} placeholder={field.placeholder} max={field.validation?.max} compact={compact}
        {...(compact ? { fit: true, style: fitStyle(field) } : {})} />;
    case "textarea":
      return (
        <div>
          <Textarea id={id} value={(value as string) ?? ""} rows={field.rows ?? 4} disabled={disabled} {...(field.validation?.maxLength ? { maxLength: field.validation.maxLength } : {})} aria-invalid={invalid || undefined} placeholder={field.placeholder ?? ""} onChange={(e) => set(e.target.value)} className={cn("rounded-xl bg-card", invalid && "border-destructive")} />
          {field.validation?.maxLength && <p className="num mt-1 text-right text-xs text-muted-foreground">{((value as string) ?? "").length}/{field.validation.maxLength}</p>}
        </div>
      );
    case "select": {
      const opts = typeof field.options === "function" ? field.options(values) : field.options;
      return <ComboSelect id={id} value={value as OptionValue | null | undefined} onChange={(v) => set(v ?? "")} options={opts} loadOptions={field.loadOptions} searchable={field.searchable} clearable={!isReq} disabled={disabled} invalid={invalid} size={size} placeholder={field.placeholder ?? "Chọn…"} />;
    }
    case "multiselect": {
      const opts = typeof field.options === "function" ? field.options(values) : field.options;
      return <ComboSelect multiple id={id} value={(value as OptionValue[] | undefined) ?? []} onChange={set} options={opts} searchable={field.searchable} clearable disabled={disabled} invalid={invalid} placeholder={field.placeholder ?? "Chọn…"} />;
    }
    case "radio": {
      const opts = typeof field.options === "function" ? field.options(values) : field.options;
      return (
        <RadioGroup value={value == null ? "" : String(value)} disabled={disabled} onValueChange={(s) => set(opts?.find((o) => String(o.value) === s)?.value ?? s)} className="flex flex-wrap gap-x-5 gap-y-2">
          {(opts ?? []).map((o) => (
            <label key={String(o.value)} className="flex cursor-pointer items-center gap-2 text-sm">
              <RadioGroupItem value={String(o.value)} disabled={o.disabled ?? false} />{o.label}
            </label>
          ))}
        </RadioGroup>
      );
    }
    case "checkbox":
      return (
        <label className={cn(compact ? "flex cursor-pointer items-center gap-2 text-sm" : "form-control-box cursor-pointer", disabled && "cursor-not-allowed opacity-50", invalid && "border-destructive")}>
          <Checkbox id={id} checked={value === true} disabled={disabled} aria-invalid={invalid || undefined} onCheckedChange={(c) => set(c === true)} className={compact ? "" : "size-[18px]"} />
          {field.checkboxText ?? field.label}
        </label>
      );
    case "date":
      return <DateField id={id} value={value as string | undefined} onChange={(v) => set(v ?? "")} disabled={disabled} invalid={invalid} clearable={!isReq} placeholder={field.placeholder} />;
    case "datetime":
      return <Input id={id} type="datetime-local" value={(value as string) ?? ""} disabled={disabled} aria-invalid={invalid || undefined} onChange={(e) => set(e.target.value)} className={cn("num bg-card", invalid && "border-destructive")} />;
    case "time":
      return <Input id={id} type="time" value={(value as string) ?? ""} disabled={disabled} aria-invalid={invalid || undefined} onChange={(e) => set(e.target.value)} className={cn("num bg-card", invalid && "border-destructive")} />;
    case "file":
      return <FileInput field={field} value={value} onChange={set} invalid={invalid} disabled={disabled} />;
    case "template":
      return <>{field.render?.({ value, set, values, error })}</>;
    default:
      return null;
  }
}

/* ───────────── Khối field: label + ô nhập + lỗi ───────────── */

function FieldBlock({ field, value, set, error, values, idPrefix, bare = false }: { field: FormField; value: unknown; set: (v: unknown) => void; error?: string | undefined; values: FormValues; idPrefix: string; /** Dùng trong ô bảng: không nhãn, ô nhập thấp */ bare?: boolean }) {
  const id = `${idPrefix}-${field.key}`;
  const showLabel = !bare && field.label && field.type !== "checkbox";
  const isFull = isFullWidth(field);
  return (
    <div className={cn("min-w-0", !bare && "space-y-1.5", bare && (isFull ? "w-full" : ""), bare && field.align === "right" && "flex justify-end")} style={bare && field.width && !isFull ? { minWidth: field.width } : undefined}>
      {showLabel && (
        <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {field.label}
          {isFieldRequired(field, values) && <span className="ml-0.5 text-destructive font-bold">*</span>}
        </Label>
      )}
      <FieldControl field={field} value={value} set={set} error={error} values={values} id={id} compact={bare} />
      {field.description && !bare && !error && <p className="text-xs text-muted-foreground">{field.description}</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function ArrayField({ field, value, setValue, errors, idPrefix }: { field: FormField; value: FormValues[]; setValue: (v: FormValues[]) => void; errors: Record<string, string>; idPrefix: string }) {
  const a = field.arrayConfig;
  if (!a) return null;
  const canAdd = !a.maxItems || value.length < a.maxItems;
  const canRemove = value.length > (a.minItems ?? 0);
  const update = (i: number, key: string, v: unknown) => setValue(value.map((it, j) => (j === i ? { ...it, [key]: v } : it)));
  if (a.variant === "table") {
    const cols = a.fields.filter((c) => c.type !== "title");
    const rows = a.ignoreRow ? value.filter((it) => !a.ignoreRow?.(it)) : value;
    const firstTotal = cols.findIndex((c) => a.totals?.[c.key]);
    // Bảng không bao giờ hẹp hơn tổng độ rộng các cột (+ STT, nút xóa, khoảng đệm ô): chật thì cuộn ngang, không ép ô nhập nhỏ lại.
    const tableMinWidth = `calc(${cols.map((c) => (isFullWidth(c) ? DEFAULT_COLUMN_WIDTH : c.width ?? DEFAULT_COLUMN_WIDTH)).join(" + ")} + ${STT_AND_ACTION_WIDTH} + ${(cols.length + 2) * CELL_PADDING_REM}rem)`;
    return (
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold">{field.label}{isFieldRequired(field, {}) && <span className="ml-0.5 text-destructive font-bold">*</span>}</p>
          <div className="flex items-center gap-2">
            {a.toolbar?.({ rows: value, setRows: setValue })}
            {canAdd && <Button type="button" variant="outline" size="sm" onClick={() => setValue([...value, { ...(a.defaultItem ?? {}) }])}><Plus className="size-4" />{a.addLabel ?? "Thêm dòng"}</Button>}
          </div>
        </div>
        {/* Bảng dùng chung với CommonTable (DataTable + Th của table-kit) để cùng kiểu tiêu đề, đường kẻ và khoảng cách */}
        <div className="overflow-hidden rounded-xl border border-border">
          <DataTable minWidth={tableMinWidth} className="[&_td]:px-2.5 [&_th]:px-2.5">
            <thead>
              <tr className="border-b border-border/70">
                <Th className="w-16 text-center">STT</Th>
                {cols.map((c) => (
                  <Th key={c.key} align={c.align ?? "left"} {...(!isFullWidth(c) && c.width ? { width: c.width } : {})}>
                    {c.label}
                    {isFieldRequired(c, {}) && <span className="ml-0.5 text-destructive font-bold">*</span>}
                  </Th>
                ))}
                <Th className="w-14"><span className="sr-only">Thao tác</span></Th>
              </tr>
            </thead>
            <tbody>
              {value.length === 0 && (
                <tr>
                  <td colSpan={cols.length + 2} className="text-center text-sm text-muted-foreground">Chưa có dòng nào{canAdd ? `. Bấm "${a.addLabel ?? "Thêm dòng"}" để thêm.` : "."}</td>
                </tr>
              )}
              {value.map((item, i) => (
                <tr key={i} className="align-middle">
                  <td className="num w-16 text-center text-muted-foreground">{i + 1}</td>
                  {cols.map((c) => (
                    <td key={c.key} className={cn(c.align === "right" && "text-right", isFullWidth(c) && "w-full")}>
                      {isFieldHidden(c, item) ? null : <FieldBlock bare field={c} value={item[c.key]} set={(v) => update(i, c.key, v)} error={errors[`${field.key}.${i}.${c.key}`]} values={item} idPrefix={`${idPrefix}-${field.key}-${i}`} />}
                    </td>
                  ))}
                  <td className="w-14 text-center">
                    <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" disabled={!canRemove} onClick={() => setValue(value.filter((_, j) => j !== i))} aria-label={`Xóa dòng ${i + 1}`}><Trash2 className="size-4" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
            {firstTotal >= 0 && (
              <tfoot className="border-t border-border/70 bg-muted/40 text-sm">
                <tr className="h-11">
                  <td colSpan={firstTotal + 1} className="px-4 font-medium">{a.totalLabel ?? "Tổng cộng"}</td>
                  {cols.slice(firstTotal).map((c) => <td key={c.key} className={cn("num px-4 font-semibold", c.align === "right" && "text-right")}>{a.totals?.[c.key]?.(rows)}</td>)}
                  <td />
                </tr>
              </tfoot>
            )}
          </DataTable>
        </div>
        {errors[field.key] && <p role="alert" className="mt-1.5 text-xs text-destructive">{errors[field.key]}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {field.label && <p className="text-sm font-medium">{field.label}{isFieldRequired(field, {}) && <span className="ml-0.5 text-destructive font-bold">*</span>}</p>}
      {value.map((item, i) => (
        <div key={i} className="rounded-xl border border-border bg-muted/30 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{a.itemLabel ?? "Dòng"} {i + 1}</span>
            {canRemove && <button type="button" onClick={() => setValue(value.filter((_, j) => j !== i))} aria-label={`Xóa dòng ${i + 1}`} className="rounded p-1 text-muted-foreground hover:bg-danger-soft hover:text-destructive"><Trash2 className="size-4" /></button>}
          </div>
          <div className={GRID_CLASS}>
            {sortByLayout(a.fields).filter((c) => !isFieldHidden(c, item)).map((c) => (
              <div key={c.key} {...gridItemProps(c.layout)}>
                <FieldBlock field={c} value={item[c.key]} set={(v) => update(i, c.key, v)} error={errors[`${field.key}.${i}.${c.key}`]} values={item} idPrefix={`${idPrefix}-${field.key}-${i}`} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {canAdd && <Button type="button" variant="outline" size="sm" onClick={() => setValue([...value, { ...(a.defaultItem ?? {}) }])}><Plus />{a.addLabel ?? "Thêm dòng"}</Button>}
      {errors[field.key] && <p role="alert" className="text-xs text-destructive">{errors[field.key]}</p>}
    </div>
  );
}

export function FieldGrid({ fields, values, errors, setValue, idPrefix, defaultColumns = 12 }: { fields: FormField[]; values: FormValues; errors: Record<string, string>; setValue: (key: string, v: unknown) => void; idPrefix: string; defaultColumns?: number }) {
  return (
    <div className={GRID_CLASS}>
      {sortByLayout(fields).filter((f) => !isFieldHidden(f, values)).map((f) => (
        <div key={f.key} {...(f.type === "title" || f.type === "tabs" || f.type === "array" ? { className: "col-span-12" } : gridItemProps({ columns: defaultColumns, ...f.layout }))}>
          {f.type === "title" ? (
            <h3 className="border-b border-border pb-1.5 pt-2 text-sm font-semibold">{f.label}</h3>
          ) : f.type === "tabs" ? (
            <TabsBlock tabs={f.tabs ?? []} values={values} errors={errors} setValue={setValue} idPrefix={`${idPrefix}-${f.key}`} defaultColumns={defaultColumns} />
          ) : f.type === "array" ? (
            <ArrayField field={f} value={(values[f.key] as FormValues[] | undefined) ?? []} setValue={(v) => setValue(f.key, v)} errors={errors} idPrefix={idPrefix} />
          ) : (
            <FieldBlock
              field={f}
              value={values[f.key]}
              set={(v) => {
                setValue(f.key, v);
                f.onChange?.(v, { setValue, values: { ...values, [f.key]: v } });
              }}
              error={errors[f.key]}
              values={values}
              idPrefix={idPrefix}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function TabsBlock({ tabs, values, errors, setValue, idPrefix, defaultColumns = 12 }: { tabs: FormTab[]; values: FormValues; errors: Record<string, string>; setValue: (key: string, v: unknown) => void; idPrefix: string; defaultColumns?: number }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  if (tabs.length === 0) return null;
  // Tab chứa lỗi được đánh dấu để người dùng biết cần mở
  const hasError = (t: FormTab) => flattenFields(t.fields).some((f) => Object.keys(errors).some((k) => k === f.key || k.startsWith(`${f.key}.`)));
  return (
    <Tabs value={active} onValueChange={setActive}>
      <TabsList>
        {tabs.map((t) => (
          <TabsTrigger key={t.key} value={t.key}>{t.label}{hasError(t) && <span className="ml-1.5 size-1.5 rounded-full bg-destructive" aria-label="Có lỗi" />}</TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((t) => (
        <TabsContent key={t.key} value={t.key} forceMount className="mt-4 data-[state=inactive]:hidden">
          <FieldGrid fields={t.fields} values={values} errors={errors} setValue={setValue} idPrefix={`${idPrefix}-${t.key}`} defaultColumns={defaultColumns} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

/* ───────────── Component ───────────── */

/**
 * Trạng thái + kiểm tra của form theo cấu hình; dùng chung cho FormSidebar và FormDialog.
 * Mỗi lần `open` chuyển sang true (hoặc `config.data` đổi) giá trị được nạp lại từ cấu hình.
 */
export function useFormEngine(config: FormConfig, open: boolean) {
  const [values, setValues] = useState<FormValues>(() => initialFormValues(config));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const idPrefix = useMemo(() => `fs-${Math.random().toString(36).slice(2, 7)}`, []);

  // So sánh theo nội dung: cha tạo `config.data` mới mỗi lần render nhưng giá trị người dùng đang nhập không được bị nạp lại.
  const dataKey = JSON.stringify(config.data ?? null);
  useEffect(() => {
    if (open) { setValues(initialFormValues(config)); setErrors({}); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dataKey, config.isEdit]);

  const setValue = (key: string, v: unknown) => {
    setValues((cur) => ({ ...cur, [key]: v }));
    setErrors((cur) => {
      const drop = Object.keys(cur).filter((k) => k === key || k.startsWith(`${key}.`));
      if (drop.length === 0) return cur;
      const next = { ...cur };
      drop.forEach((k) => delete next[k]);
      return next;
    });
  };

  /** Kiểm tra: có lỗi thì hiện lỗi, focus ô lỗi đầu tiên và trả về null; hợp lệ thì trả về giá trị đã làm sạch */
  const submit = (): FormValues | null => {
    const errs = validateForm(config.fields, values, config.tabs);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return null;
    }
    return collect(config.fields, values, config.tabs);
  };

  return { values, errors, setValue, submit, formRef, idPrefix, hasErrors: Object.keys(errors).length > 0 };
}

/* ───────────── Component ───────────── */

/**
 * Form động trong panel trượt (thay cho dynamic-form-sidebar).
 * Khai báo field bằng cấu hình; hỗ trợ lưới 12 cột, kiểm tra hợp lệ, tabs, danh sách dòng (array), tệp đính kèm.
 */
export function FormSidebar({ open, onOpenChange, config, saving = false, side = "right", width = "lg", onSave, onCancel, className }: FormSidebarProps) {
  const { values, errors, setValue, submit, formRef, idPrefix } = useFormEngine(config, open);
  const cols = config.defaultColumns ?? 12;

  const close = () => { onCancel?.(); onOpenChange(false); };
  const handleOpenChange = (o: boolean) => { if (saving && !o) return; if (!o) onCancel?.(); onOpenChange(o); };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const out = submit();
    if (out) onSave(out);
  };

  const title = config.isEdit && config.editTitle ? config.editTitle : config.title;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side={side} className={cn("flex w-full flex-col gap-0 p-0", WIDTH[width], className)}>
        <form ref={formRef} onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <SheetHeader className="border-b border-border px-6 py-4 text-left">
            <SheetTitle className="text-base">{title}</SheetTitle>
            <SheetDescription className={config.description ? "" : "sr-only"}>{config.description ?? "Nhập thông tin rồi bấm lưu"}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {config.tabs && config.tabs.length > 0 && <TabsBlock tabs={config.tabs} values={values} errors={errors} setValue={setValue} idPrefix={idPrefix} defaultColumns={cols} />}
            {config.fields.length > 0 && <FieldGrid fields={config.fields} values={values} errors={errors} setValue={setValue} idPrefix={idPrefix} defaultColumns={cols} />}
            {config.afterFields}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border px-6 py-3">
            <div>{config.extraFooter}</div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={close} disabled={saving}><X />{config.cancelLabel ?? "Hủy"}</Button>
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />}{config.submitLabel ?? (config.isEdit ? "Cập nhật" : "Lưu")}</Button>
            </div>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
