import { useState, type ReactNode } from "react";
import { Download, FileText, ImageOff } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, type Tone } from "@/components/app/StatusBadge";
import { DataTable, Th } from "@/components/app/table-kit";
import placeholderImage from "@/assets/product-placeholder.png";
import { fmtNum, fmtVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatDateValue } from "./CommonTable";
import { GRID_CLASS, MODAL_WIDTH_CLASS, gridItemProps, sortByLayout } from "./layout";
import type { FieldLayout, Option } from "./types";

/* ───────────── Kiểu dữ liệu ───────────── */

export type ViewData = Record<string, unknown>;
export type ViewFieldType = "text" | "number" | "money" | "date" | "datetime" | "status" | "link" | "toggle" | "image" | "file" | "array" | "title" | "tabs" | "template";

export type ViewTab = {
  key: string;
  label: string;
  fields?: ViewField[];
  /** Tự vẽ nội dung tab (thay cho `fields`) */
  render?: (data: ViewData) => ReactNode;
  actions?: ViewAction[];
};

export type ViewField = {
  key: string;
  label?: string;
  type?: ViewFieldType;
  /** Lấy giá trị tùy biến thay cho data[key] */
  value?: (data: ViewData) => unknown;
  layout?: FieldLayout;
  hidden?: boolean | ((data: ViewData) => boolean);
  /** Ánh xạ giá trị → nhãn (text) */
  options?: Option[];
  /** type "status" */
  statusMap?: Record<string, { label?: string; tone?: Tone }>;
  /** type "toggle": nhãn khi bật / tắt */
  toggleLabels?: [string, string];
  /** type "link" */
  onLinkClick?: (value: unknown, data: ViewData) => void;
  /** type "array": các cột của bảng con (dữ liệu là mảng object) */
  columns?: ViewField[];
  /** type "tabs": tab con */
  tabs?: ViewTab[];
  /** type "template" (hoặc ghi đè bất kỳ field nào) */
  render?: (ctx: { value: unknown; data: ViewData }) => ReactNode;
};

export type ViewAction = {
  key: string;
  label: string;
  icon?: ReactNode;
  variant?: ButtonProps["variant"];
  hide?: (data: ViewData) => boolean;
  disabled?: (data: ViewData) => boolean;
  onClick: (data: ViewData) => void;
};

export type ViewConfig = {
  title: string;
  subtitle?: string;
  /** Badge cạnh tiêu đề, vd <StatusBadge /> */
  badge?: ReactNode;
  data: ViewData;
  fields?: ViewField[];
  tabs?: ViewTab[];
  actions?: ViewAction[];
  /** Số cột mặc định của lưới (1-12, mặc định 6 = 2 cột) */
  defaultColumns?: number;
  /** Tự vẽ toàn bộ nội dung (thay cho fields / tabs) */
  content?: ReactNode;
};


export type ViewDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: ViewConfig;
  onTabChange?: (key: string) => void;
  className?: string;
};

const resolveHidden = (h: ViewField["hidden"], data: ViewData) => (typeof h === "function" ? h(data) : !!h);
const getValue = (f: ViewField, data: ViewData) => (f.value ? f.value(data) : data[f.key]);

/* ───────────── Hiển thị một giá trị ───────────── */

const EMPTY = <span className="text-muted-foreground">—</span>;
const isBlank = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

function FileIcon({ url }: { url: string }) {
  const u = url.toLowerCase().split("?")[0] ?? "";
  const tone = u.endsWith(".pdf") ? "text-destructive" : /\.xlsx?$/.test(u) ? "text-success" : /\.docx?$/.test(u) ? "text-primary" : "text-muted-foreground";
  return <FileText className={cn("size-4 shrink-0", tone)} />;
}
const nameOf = (url: string) => { try { return decodeURIComponent(url.split("?")[0]?.split("/").pop() ?? url); } catch { return url; } };

function ImageValue({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  return broken || !src ? (
    <img
      src={placeholderImage}
      alt="Không có ảnh"
      className="size-20 rounded-xl bg-muted/40 object-cover border border-border/70 shadow-2xs"
    />
  ) : (
    <a href={src} target="_blank" rel="noreferrer">
      <img
        src={src}
        alt=""
        onError={() => setBroken(true)}
        className="max-h-40 rounded-xl bg-muted object-cover border border-border/70 shadow-2xs"
      />
    </a>
  );
}

export function ViewValue({ field, data }: { field: ViewField; data: ViewData }) {
  const v = getValue(field, data);
  if (field.render) return <>{field.render({ value: v, data })}</>;
  if (field.type === "toggle") {
    const [on, off] = field.toggleLabels ?? ["Hoạt động", "Ngừng hoạt động"];
    return <StatusBadge status={v ? on : off} tone={v ? "success" : "neutral"} />;
  }
  if (isBlank(v)) return EMPTY;
  switch (field.type) {
    case "number": return <span className="num">{typeof v === "number" ? fmtNum(v) : String(v)}</span>;
    case "money": return <span className="num">{typeof v === "number" ? fmtVnd(v) : String(v)}</span>;
    case "date": return <span className="num">{formatDateValue(v)}</span>;
    case "datetime": return <span className="num">{formatDateValue(v, true)}</span>;
    case "status": {
      const m = field.statusMap?.[String(v)];
      return <StatusBadge status={m?.label ?? String(v)} {...(m?.tone ? { tone: m.tone } : {})} />;
    }
    case "link":
      return <button type="button" onClick={() => field.onLinkClick?.(v, data)} className="text-left font-medium text-primary hover:underline">{String(v)}</button>;
    case "image":
      return <ImageValue src={String(v)} />;
    case "file": {
      const urls = (Array.isArray(v) ? v : [v]).map(String);
      return (
        <ul className="space-y-1.5">
          {urls.map((u) => (
            <li key={u} className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2">
              <FileIcon url={u} />
              <a href={u} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:underline">{nameOf(u)}</a>
              <a href={u} download aria-label={`Tải ${nameOf(u)}`} className="text-muted-foreground hover:text-primary"><Download className="size-4" /></a>
            </li>
          ))}
        </ul>
      );
    }
    case "array": {
      const rows = Array.isArray(v) ? (v as ViewData[]) : [];
      const cols = field.columns ?? [];
      return (
        <div className="overflow-hidden rounded-xl border border-border">
          <DataTable minWidth={0}>
            <thead>
              <tr className="border-b border-border/70">
                <Th className="w-16 text-center">STT</Th>
                {cols.map((c) => <Th key={c.key} align={c.type === "number" || c.type === "money" ? "right" : "left"}>{c.label}</Th>)}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={cols.length + 1} className="text-center text-muted-foreground">Chưa có dòng nào.</td></tr>}
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="num w-16 text-center text-muted-foreground">{i + 1}</td>
                  {cols.map((c) => <td key={c.key} className={cn((c.type === "number" || c.type === "money") && "text-right")}><ViewValue field={c} data={r} /></td>)}
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      );
    }
    default: {
      const opt = field.options?.find((o) => o.value === v);
      return <span className="break-words">{opt?.label ?? String(v)}</span>;
    }
  }
}

/* ───────────── Lưới field ───────────── */

export function ViewFields({ fields, data, defaultColumns = 4 }: { fields: ViewField[]; data: ViewData; defaultColumns?: number }) {
  return (
    <div className={GRID_CLASS}>
      {sortByLayout(fields.map((f) => ({ ...f, layout: { columns: defaultColumns, ...f.layout } }))).filter((f) => !resolveHidden(f.hidden, data)).map((f) => {
        const wide = f.type === "title" || f.type === "tabs" || f.type === "array" || f.type === "image" || f.type === "file";
        const item = wide ? { className: "col-span-12", style: {} } : gridItemProps(f.layout);
        return (
          <div key={f.key} className={cn("min-w-0", item.className)} style={item.style}>
            {f.type === "title" ? (
              <h3 className="border-b border-border pb-1.5 pt-2 text-sm font-semibold">{f.label}</h3>
            ) : f.type === "tabs" ? (
              <ViewTabs tabs={f.tabs ?? []} data={data} defaultColumns={defaultColumns} />
            ) : (
              <>
                {f.type === "array"
                  ? f.label && <p className="mb-2 text-sm font-semibold">{f.label}</p>
                  : f.label && <p className="mb-1 text-xs font-medium text-muted-foreground">{f.label}</p>}
                {/* Giống ô nhập của form nhưng chỉ đọc; bảng con giống bảng chi tiết của form; khối `template` tự vẽ */}
                {f.type === "array" || f.type === "template" ? <ViewValue field={f} data={data} /> : <div className="form-control-readonly"><ViewValue field={f} data={data} /></div>}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ActionBar({ actions, data, className }: { actions: ViewAction[]; data: ViewData; className?: string }) {
  const visible = actions.filter((a) => !a.hide?.(data));
  if (visible.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap justify-end gap-2", className)}>
      {visible.map((a) => <Button key={a.key} variant={a.variant ?? "default"} disabled={a.disabled?.(data) ?? false} onClick={() => a.onClick(data)}>{a.icon}{a.label}</Button>)}
    </div>
  );
}

function ViewTabs({ tabs, data, defaultColumns, onChange }: { tabs: ViewTab[]; data: ViewData; defaultColumns: number; onChange?: ((key: string) => void) | undefined }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  if (tabs.length === 0) return null;
  return (
    <Tabs value={active} onValueChange={(k) => { setActive(k); onChange?.(k); }}>
      <TabsList>{tabs.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}</TabsList>
      {tabs.map((t) => (
        <TabsContent key={t.key} value={t.key} className="mt-4 space-y-4">
          {t.render ? t.render(data) : t.fields && <ViewFields fields={t.fields} data={data} defaultColumns={defaultColumns} />}
          {t.actions && <ActionBar actions={t.actions} data={data} className="border-t border-border pt-3" />}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/* ───────────── Component ───────────── */

/**
 * Hộp thoại xem chi tiết chỉ đọc (cùng kiểu với FormDialog): tiêu đề + trạng thái,
 * lưới field theo kiểu (text / number / money / date / status / link / image / file / array…), chia tab, chân nút hành động.
 */
export function ViewDialog({ open, onOpenChange, config, onTabChange, className }: ViewDialogProps) {
  const cols = config.defaultColumns ?? 4;
  const hasActions = !!config.actions && config.actions.some((a) => !a.hide?.(config.data));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0", MODAL_WIDTH_CLASS, className)}>
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12 text-left">
          <div className="flex items-center gap-3">
            <DialogTitle className="min-w-0 truncate text-base">{config.title}</DialogTitle>
            {config.badge}
          </div>
          <DialogDescription className={config.subtitle ? "" : "sr-only"}>{config.subtitle ?? "Thông tin chi tiết"}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {config.content ?? (
            <>
              {config.fields && config.fields.length > 0 && <ViewFields fields={config.fields} data={config.data} defaultColumns={cols} />}
              {config.tabs && config.tabs.length > 0 && <ViewTabs tabs={config.tabs} data={config.data} defaultColumns={cols} onChange={onTabChange} />}
            </>
          )}
        </div>
        {hasActions && <ActionBar actions={config.actions!} data={config.data} className="shrink-0 items-center border-t border-border px-6 py-3" />}
      </DialogContent>
    </Dialog>
  );
}

export const ViewSidebar = ViewDialog;
export type ViewSidebarProps = ViewDialogProps & { width?: unknown };
