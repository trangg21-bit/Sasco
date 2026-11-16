import { useMemo, useState, useEffect, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { dateKey } from "@/lib/format";

export type SortState<T> = { key: keyof T; dir: "asc" | "desc" } | null;

export function useTable<T>(
  rows: T[],
  opts: {
    search: (r: T) => string;
    pageSize?: number;
    initialSort?: SortState<T> | undefined;
    query?: string;
  },
) {
  const controlled = opts.query !== undefined;
  const [internalQuery, setInternalQuery] = useState("");
  const query = controlled ? (opts.query as string) : internalQuery;
  const setQuery = (v: string) => {
    if (!controlled) setInternalQuery(v);
  };
  const [sort, setSort] = useState<SortState<T>>(opts.initialSort ?? null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(opts.pageSize ?? 10);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let r = q ? rows.filter((x) => opts.search(x).toLowerCase().includes(q)) : rows.slice();
    if (sort) {
      r = r.slice().sort((a, b) => {
        const av = a[sort.key],
          bv = b[sort.key];
        let c: number;
        if (typeof av === "number" && typeof bv === "number") c = av - bv;
        else {
          const as = String(av),
            bs = String(bv);
          c = /^\d{2}\/\d{2}\/\d{4}/.test(as)
            ? dateKey(as) - dateKey(bs)
            : as.localeCompare(bs, "vi");
        }
        return sort.dir === "asc" ? c : -c;
      });
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, query, sort]);

  useEffect(() => setPage(1), [query, rows, pageSize]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const toggleSort = (key: keyof T) =>
    setSort((s) =>
      !s || s.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null,
    );

  return {
    query,
    setQuery,
    sort,
    toggleSort,
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    pageCount,
    pageRows,
    filtered,
    total: filtered.length,
  };
}

/**
 * Bộ lọc chỉ áp dụng khi bấm "Tìm kiếm": draft là giá trị đang chọn trên giao diện,
 * applied là giá trị bảng đang dùng để lọc. setLive dùng cho các control áp ngay (tab trạng thái).
 */
export function useAppliedFilters<T extends Record<string, string>>(
  start: T,
  opts?: { neutral?: Partial<T>; onApply?: (a: T) => void },
) {
  const [initial] = useState(() => ({ ...start, ...opts?.neutral }) as T);
  const [draft, setDraft] = useState<T>(start);
  const [applied, setApplied] = useState<T>(start);
  const onApply = opts?.onApply;
  const set = <K extends keyof T>(k: K, v: T[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setLive = <K extends keyof T>(k: K, v: T[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setApplied((a) => ({ ...a, [k]: v }));
  };
  const apply = () => {
    setApplied(draft);
    onApply?.(draft);
  };
  const reset = () => {
    setDraft(initial);
    setApplied(initial);
    onApply?.(initial);
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied);
  const hasApplied = JSON.stringify(applied) !== JSON.stringify(initial);
  return { draft, applied, set, setLive, apply, reset, dirty, hasApplied };
}

export function SortableHead<T>({
  label,
  k,
  sort,
  onSort,
  align = "left",
  className,
  rowSpan,
  colSpan,
}: {
  label: string;
  k: keyof T;
  sort: SortState<T>;
  onSort: (k: keyof T) => void;
  align?: "left" | "right" | "center";
  className?: string;
  rowSpan?: number;
  colSpan?: number;
}) {
  const active = sort?.key === k;
  const Icon = !active ? ArrowUpDown : sort!.dir === "asc" ? ArrowUp : ArrowDown;
  const isRight = align === "right" || className?.includes("text-right");
  const isCenter = align === "center" || className?.includes("text-center");

  return (
    <th
      rowSpan={rowSpan}
      colSpan={colSpan}
      className={cn(
        "h-11 px-3 align-middle text-xs font-medium text-muted-foreground",
        isRight ? "text-right" : isCenter ? "text-center" : "text-left",
        className,
      )}
      aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "inline-flex h-5 items-center gap-1.5 rounded px-1 -mx-1 text-xs font-medium leading-none align-middle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active && "text-foreground",
        )}
      >
        <span className="leading-none">{label}</span>
        <Icon className={cn("size-3.5 shrink-0", !active && "opacity-40")} />
      </button>
    </th>
  );
}

export function Th({
  children,
  align = "left",
  className,
  rowSpan,
  colSpan,
  width,
}: {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  rowSpan?: number;
  colSpan?: number;
  /** Độ rộng cột (CSS), vd "8rem" */
  width?: string;
}) {
  const isRight = align === "right" || className?.includes("text-right");
  const isCenter = align === "center" || className?.includes("text-center");

  return (
    <th
      rowSpan={rowSpan}
      colSpan={colSpan}
      style={width ? { width } : undefined}
      className={cn(
        "h-11 px-3 align-middle text-xs font-medium text-muted-foreground",
        isRight ? "text-right" : isCenter ? "text-center" : "text-left",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex h-5 items-center px-1 -mx-1 text-xs font-medium leading-none align-middle",
          isRight ? "justify-end" : isCenter ? "justify-center" : "justify-start",
        )}
      >
        {children}
      </span>
    </th>
  );
}

export function DataTable({ children, minWidth = 960, maxHeight, className }: { children: ReactNode; /** px, hoặc chuỗi CSS (vd `calc(...)`) */ minWidth?: number | string; /** Ghi đè kiểu của <table>, vd `[&_td]:px-2.5` để bảng gọn hơn */ className?: string; /** Chiều cao tối đa: bảng cuộn dọc và giữ cố định hàng tiêu đề */ maxHeight?: number | string }) {
  return (
    <div className={cn("w-full overflow-x-auto", maxHeight != null && "overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card")} style={maxHeight != null ? { maxHeight } : undefined}>
      <table className={cn("w-full text-left text-sm [&_tbody_tr]:h-14 [&_tbody_tr]:border-t [&_tbody_tr]:border-border/70 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-muted/60 [&_td]:px-4 [&_td]:py-2 [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_th]:px-4 [&_thead_th]:align-middle [&_thead_tr]:h-11 [&_tr.total]:bg-primary-soft [&_tr.total]:font-semibold", className)} style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

/**
 * Trạng thái "không có dữ liệu" dùng chung (bảng, biểu đồ, danh sách): biểu tượng hộp thư trong ô tròn góc, tiêu đề, dòng gợi ý.
 * Nội dung luôn nằm chính giữa vùng chứa; muốn căn giữa theo chiều dọc trong một khung cố định thì đặt chiều cao cho `className`
 * (vd. `h-[17rem]`).
 */
export function EmptyState({ title, hint, className, children }: { title: string; hint?: string | undefined; className?: string | undefined; children?: ReactNode }) {
  return (
    <div className={cn("grid place-items-center px-4 py-10 text-center", className)}>
      <div>
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted">
          <Inbox className="size-6 text-muted-foreground" />
        </div>
        <p className="mt-3 text-[13px] font-medium">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {children}
      </div>
    </div>
  );
}

export function EmptyRow({ colSpan, onReset }: { colSpan: number; onReset?: () => void }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-12 text-center">
        <div className="mx-auto grid size-11 place-items-center rounded-xl bg-muted">
          <Inbox className="size-5 text-muted-foreground" />
        </div>
        <p className="mt-2.5 text-sm font-medium">Không tìm thấy dữ liệu phù hợp</p>
        <p className="text-xs text-muted-foreground">Thử thay đổi từ khóa hoặc bộ lọc.</p>
        {onReset && (
          <Button variant="outline" size="sm" className="mt-2.5 h-8 text-xs" onClick={onReset}>
            Xóa bộ lọc
          </Button>
        )}
      </td>
    </tr>
  );
}

/** Các số trang cần hiện: ≤7 trang hiện hết; nhiều hơn thì rút gọn bằng "…" quanh trang hiện tại. */
export function pageWindow(page: number, pageCount: number): (number | "…")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const keep = new Set([1, pageCount, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pageCount));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((p, i) => { const prev = sorted[i - 1]; if (prev !== undefined && p - prev > 1) out.push("…"); out.push(p); });
  return out;
}

export function TablePagination({ page, pageCount, total, pageSize, setPage, setPageSize }: {
  page: number; pageCount: number; total: number; pageSize: number; setPage: (p: number) => void; setPageSize: (n: number) => void;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-2.5 text-sm text-muted-foreground">
      <span>
        Hiển thị{" "}
        <span className="num font-medium text-foreground">
          {from}–{to}
        </span>{" "}
        trên <span className="num font-medium text-foreground">{total}</span> dòng
      </span>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span>Số dòng</span>
          <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
            <SelectTrigger className="h-7 w-[68px] text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 50].map((n) => (
                <SelectItem key={n} value={String(n)} className="text-sm">
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Trang trước"><ChevronLeft className="size-4" /></Button>
          {pageWindow(page, pageCount).map((p, i) => p === "…"
            ? <span key={`gap-${i}`} className="grid size-8 place-items-center text-muted-foreground" aria-hidden>…</span>
            : <Button key={p} variant={p === page ? "default" : "ghost"} size="icon" className="num size-8" onClick={() => setPage(p)}>{p}</Button>)}
          <Button variant="outline" size="icon" className="size-8" disabled={page >= pageCount} onClick={() => setPage(page + 1)} aria-label="Trang sau"><ChevronRight className="size-4" /></Button>
        </div>
      </div>
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
  onEnter,
  label,
}: {
  /** aria-label cho ô nhập */
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
  onEnter?: () => void;
}) {
  return (
    <div className={cn("relative w-64", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        {...(label ? { "aria-label": label } : {})}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 rounded-full border border-input/60 bg-muted/40 pl-9 pr-7 text-xs focus-visible:bg-card focus-visible:border-primary"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter?.();
          }
        }}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Xóa tìm kiếm"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}

export function FilterSelect({
  value,
  onChange,
  options,
  allLabel,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  allLabel: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          "h-9 w-44 bg-card text-xs",
          value !== "all" && "border-primary/40 text-primary",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all" className="text-xs">
          {allLabel}
        </SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-xs">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export const toOptions = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));

export function SearchButton({
  onClick,
  dirty,
  className,
}: {
  onClick: () => void;
  dirty?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      onClick={onClick}
      className={cn("relative h-10 shrink-0 text-xs rounded-xl shadow-xs px-4 font-medium", className)}
    >
      <Search className="size-3.5" />
      Tìm kiếm
      {dirty && (
        <span
          className="absolute -right-1 -top-1 size-2 rounded-full bg-warning ring-2 ring-card"
          aria-hidden="true"
        />
      )}
    </Button>
  );
}

export function ResetFilters({
  onClick,
  disabled,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={onClick}
      disabled={disabled}
      aria-label="Xóa lọc"
      title="Xóa lọc"
      className={cn(
        "group size-10 shrink-0 rounded-xl text-muted-foreground hover:border-primary/40 hover:bg-primary-soft hover:text-primary active:scale-95 active:bg-primary/15 disabled:opacity-45 [&_svg]:transition-transform [&_svg]:duration-300 group-hover:[&_svg]:-rotate-180",
        className,
      )}
    >
      <RotateCcw className="size-3.5" />
    </Button>
  );
}
