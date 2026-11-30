import { useMemo, useState, useEffect, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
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
        "h-11 px-3 align-middle text-xs font-bold text-[#1E4A8C] uppercase tracking-wider select-none",
        isRight ? "text-right" : isCenter ? "text-center" : "text-left",
        className,
      )}
      aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "group/sort inline-flex h-5 items-center gap-1.5 text-xs font-bold text-[#1E4A8C] leading-none align-middle cursor-pointer transition-colors duration-150 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          active && "text-blue-700 font-extrabold",
        )}
      >
        <span className="leading-none">{label}</span>
        <Icon
          className={cn(
            "size-3.5 shrink-0 transition-colors duration-150",
            !active
              ? "text-[#1E4A8C]/50 opacity-70 group-hover/sort:text-blue-700 group-hover/sort:opacity-100"
              : "text-blue-700",
          )}
        />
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
        "h-11 px-3 align-middle text-xs font-bold text-[#1E4A8C] uppercase tracking-wider",
        isRight ? "text-right" : isCenter ? "text-center" : "text-left",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex h-5 items-center px-1 -mx-1 text-xs font-bold text-[#1E4A8C] leading-none align-middle",
          isRight ? "justify-end" : isCenter ? "justify-center" : "justify-start",
        )}
      >
        {children}
      </span>
    </th>
  );
}

export function DataTable({ children, minWidth = 960, maxHeight, className }: { children: ReactNode; /** px, hoặc chuỗi CSS (vd `calc(...)`) */ minWidth?: number | string; /** Ghi đè kiểu của <table>, vd `[&_td]:px-2.5` để bảng gọn hơn */ className?: string; /** Chiều cao tối đa: bảng cuộn dọc và giữ cố định hàng tiêu đề */ maxHeight?: number | string | null }) {
  const hasMaxHeight = maxHeight != null && maxHeight !== "none";
  return (
    <div className={cn("w-full overflow-x-auto", hasMaxHeight && "overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-[#EEF4FD] [&_thead_th]:shadow-[inset_0_-1px_0_rgba(191,219,254,0.85)]")} style={hasMaxHeight ? { maxHeight } : undefined}>
      <table className={cn("w-full text-left text-[13px] [&_tbody_tr]:h-11.5 [&_tbody_tr]:border-t [&_tbody_tr]:border-slate-200/60 [&_tbody_tr]:transition-colors [&_tbody_tr]:bg-card [&_tbody_tr:nth-child(even)]:bg-[#F8FAFD] [&_tbody_tr:hover]:bg-[#EDF3FF] [&_tbody_tr:nth-child(even):hover]:bg-[#EDF3FF] [&_tbody_tr[data-state=selected]]:bg-primary-soft [&_td]:px-4 [&_td]:py-2 [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_th]:px-4 [&_thead_th]:align-middle [&_thead_tr]:h-10.5 [&_thead_tr]:bg-[#EEF4FD] [&_thead_tr]:border-b [&_thead_tr]:border-blue-200/70 [&_tr.total]:bg-primary-soft [&_tr.total]:font-semibold", className)} style={{ minWidth }}>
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

export function TablePagination({
  page,
  pageCount,
  total,
  pageSize,
  setPage,
  setPageSize,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  setPage: (p: number) => void;
  setPageSize: (n: number) => void;
}) {
  const safePageCount = Math.max(1, pageCount);
  return (
    <div className="flex flex-wrap items-center justify-end gap-3.5 border-t border-slate-200/70 bg-white px-5 py-2.5 text-xs text-slate-600 select-none">
      {/* Tổng cộng */}
      <div className="text-[13px] text-slate-600 font-normal mr-1">
        Tổng cộng: {total}
      </div>

      {/* Điều hướng trang */}
      <div className="flex items-center gap-1">
        {/* Về trang đầu << */}
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage(1)}
          className="size-7.5 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          title="Trang đầu"
          aria-label="Trang đầu"
        >
          <ChevronsLeft className="size-4" />
        </button>

        {/* Lùi 1 trang < */}
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
          className="size-7.5 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          title="Trang trước"
          aria-label="Trang trước"
        >
          <ChevronLeft className="size-4" />
        </button>

        {/* Danh sách các trang */}
        {pageWindow(page, safePageCount).map((p, i) =>
          p === "…" ? (
            <span
              key={`gap-${i}`}
              className="grid size-7.5 place-items-center text-slate-400 text-xs"
              aria-hidden
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              className={cn(
                "size-7.5 rounded-full text-[13px] font-medium transition-all flex items-center justify-center cursor-pointer",
                p === page
                  ? "bg-[#EBF3FE] text-[#1657CB] font-semibold"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              )}
            >
              {p}
            </button>
          )
        )}

        {/* Tiến 1 trang > */}
        <button
          type="button"
          disabled={page >= safePageCount}
          onClick={() => setPage(page + 1)}
          className="size-7.5 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          title="Trang sau"
          aria-label="Trang sau"
        >
          <ChevronRight className="size-4" />
        </button>

        {/* Đến trang cuối >> */}
        <button
          type="button"
          disabled={page >= safePageCount}
          onClick={() => setPage(safePageCount)}
          className="size-7.5 grid place-items-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          title="Trang cuối"
          aria-label="Trang cuối"
        >
          <ChevronsRight className="size-4" />
        </button>
      </div>

      {/* Chọn số dòng */}
      <div className="ml-1">
        <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
          <SelectTrigger className="h-8 min-w-[68px] rounded-full border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 focus:ring-1 focus:ring-primary/20 cursor-pointer">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {[10, 20, 50, 100].map((n) => (
              <SelectItem key={n} value={String(n)} className="text-xs cursor-pointer">
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
    <div className={cn("relative w-64 group/search", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400 group-focus-within/search:text-primary transition-colors duration-200" />
      <Input
        {...(label ? { "aria-label": label } : {})}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 rounded-full border border-slate-200/90 bg-white pl-9.5 pr-8 text-xs font-medium text-slate-800 shadow-2xs placeholder:text-slate-400 hover:border-slate-300 hover:bg-slate-50/40 focus-visible:bg-white focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all duration-200"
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
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:scale-90 transition-all duration-150"
        >
          <X className="size-3.5" />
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
  const isFiltered = value !== "all";
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          "h-10 w-44 rounded-full border border-slate-200/90 bg-white text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-300 hover:bg-slate-50/40 focus:ring-2 focus:ring-primary/20 transition-all duration-200 cursor-pointer",
          isFiltered && "border-primary/60 bg-blue-50/30 text-primary font-semibold shadow-xs",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="rounded-xl border border-slate-200 shadow-lg animate-in fade-in-0 zoom-in-95 duration-150">
        <SelectItem value="all" className="text-xs rounded-lg hover:bg-blue-50 hover:text-primary transition-colors cursor-pointer">
          {allLabel}
        </SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-xs rounded-lg hover:bg-blue-50 hover:text-primary transition-colors cursor-pointer">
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
      className={cn(
        "relative h-10 shrink-0 text-[13px] rounded-full px-5 font-semibold bg-[#1657CB] hover:bg-[#1249AF] text-white shadow-sm shadow-blue-600/20 active:scale-95 transition-all duration-200 cursor-pointer",
        className,
      )}
    >
      <Search className="size-4 transition-transform duration-200" />
      Tìm kiếm
      {dirty && (
        <span
          className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-amber-400 ring-2 ring-white animate-pulse"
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
        "group size-10 shrink-0 rounded-full border-slate-200/90 bg-white text-slate-500 shadow-2xs hover:border-blue-300 hover:bg-blue-50 hover:text-primary active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 cursor-pointer",
        "[&_svg]:transition-transform [&_svg]:duration-500 group-hover:[&_svg]:-rotate-180",
        className,
      )}
    >
      <RotateCcw className="size-4" />
    </Button>
  );
}
