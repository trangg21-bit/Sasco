import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download, FileText, ImageOff } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, type Tone } from "@/components/app/StatusBadge";
import { fmtNum, fmtVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatDateValue } from "./CommonTable";
import { GRID_CLASS, gridItemProps, sortByLayout } from "./layout";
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

export type ViewNavigation = {
  /** Vị trí hiện tại, bắt đầu từ 0 */
  index: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
};

export type ViewSidebarProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: ViewConfig;
  side?: "right" | "left";
  width?: "md" | "lg" | "xl";
  /** Hiện nút ‹ › để chuyển qua lại giữa các bản ghi trong danh sách */
  navigation?: ViewNavigation | undefined;
  onTabChange?: (key: string) => void;
  className?: string;
};

const WIDTH = { md: "sm:max-w-md", lg: "sm:max-w-lg", xl: "sm:max-w-2xl" } as const;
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
  return broken
    ? <span className="grid size-20 place-items-center rounded-xl bg-muted text-muted-foreground"><ImageOff className="size-5" /></span>
    : <a href={src} target="_blank" rel="noreferrer"><img src={src} alt="" onError={() => setBroken(true)} className="max-h-40 rounded-xl bg-muted object-cover" /></a>;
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
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>{cols.map((c) => <th key={c.key} className={cn("px-3 py-2 text-left font-medium", (c.type === "number" || c.type === "money") && "text-right")}>{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  {cols.map((c) => <td key={c.key} className={cn("px-3 py-2", (c.type === "number" || c.type === "money") && "text-right")}><ViewValue field={c} data={r} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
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

export function ViewFields({ fields, data, defaultColumns = 6 }: { fields: ViewField[]; data: ViewData; defaultColumns?: number }) {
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
                {f.label && <p className="mb-0.5 text-xs text-muted-foreground">{f.label}</p>}
                <div className="text-sm font-medium"><ViewValue field={f} data={data} /></div>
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
 * Panel trượt xem chi tiết (thay cho dynamic-view-sidebar). Chỉ đọc: hiển thị field theo kiểu
 * (text / number / money / date / status / link / image / file / array…), chia tab, nút hành động và
 * điều hướng ‹ › giữa các bản ghi.
 */
export function ViewSidebar({ open, onOpenChange, config, side = "right", width = "lg", navigation, onTabChange, className }: ViewSidebarProps) {
  const cols = config.defaultColumns ?? 6;
  const nav = navigation;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={side} className={cn("flex w-full flex-col gap-0 p-0", WIDTH[width], className)}>
        <SheetHeader className="border-b border-border px-6 py-4 pr-12 text-left">
          <div className="flex items-center gap-3">
            <SheetTitle className="num min-w-0 truncate text-base">{config.title}</SheetTitle>
            {config.badge}
            {nav && (
              <div className="ml-auto flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                <Button variant="ghost" size="icon" className="size-8" disabled={nav.index <= 0} onClick={nav.onPrevious} aria-label="Bản ghi trước"><ChevronLeft /></Button>
                <span className="num min-w-12 text-center">{nav.index + 1} / {nav.total}</span>
                <Button variant="ghost" size="icon" className="size-8" disabled={nav.index >= nav.total - 1} onClick={nav.onNext} aria-label="Bản ghi sau"><ChevronRight /></Button>
              </div>
            )}
          </div>
          <SheetDescription className={config.subtitle ? "" : "sr-only"}>{config.subtitle ?? "Thông tin chi tiết"}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {config.content ?? (
            <>
              {config.fields && config.fields.length > 0 && <ViewFields fields={config.fields} data={config.data} defaultColumns={cols} />}
              {config.tabs && config.tabs.length > 0 && <ViewTabs tabs={config.tabs} data={config.data} defaultColumns={cols} onChange={onTabChange} />}
            </>
          )}
        </div>
        {config.actions && config.actions.some((a) => !a.hide?.(config.data)) && <ActionBar actions={config.actions} data={config.data} className="border-t border-border px-6 py-3" />}
      </SheetContent>
    </Sheet>
  );
}
