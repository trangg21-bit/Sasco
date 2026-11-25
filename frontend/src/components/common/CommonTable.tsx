import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { format, isValid, parseISO } from "date-fns";
import { Copy, ImageOff, Loader2, MoreHorizontal, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { StatusBadge, type Tone } from "@/components/app/StatusBadge";
import { DataTable, EmptyState, SortableHead, TablePagination, Th, type SortState } from "@/components/app/table-kit";
import placeholderImage from "@/assets/product-placeholder.png";
import { fmtNum, fmtVnd } from "@/lib/format";
import { copyToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import type { RowAction } from "./types";

/* ───────────── Kiểu dữ liệu ───────────── */

export type ColumnType = "text" | "number" | "money" | "date" | "datetime" | "datetimesec" | "status" | "image" | "custom";

export type TableColumn<T> = {
  /** Khóa cột, đồng thời là đường dẫn giá trị mặc định (hỗ trợ lồng: "account.name") */
  key: string;
  title: string;
  type?: ColumnType;
  /** Lấy giá trị tùy biến thay cho `key` */
  value?: (row: T) => unknown;
  /** Bắt buộc với type "custom" (hoặc ghi đè cách hiển thị bất kỳ cột nào) */
  render?: (row: T, index: number) => ReactNode;
  /** Mặc định true */
  sortable?: boolean;
  /** Tên trường gửi lên server khi sắp xếp (mặc định `key`) */
  sortField?: string;
  align?: "left" | "right" | "center";
  headerClassName?: string;
  cellClassName?: string | ((row: T) => string);
  hide?: boolean | (() => boolean);
  /** Cắt chữ dài quá số ký tự này và hiện tooltip đầy đủ */
  maxLength?: number;
  bold?: boolean;
  /** Cột định danh (vd. số phiếu): chữ đậm màu chính */
  primary?: boolean;
  /** Hiện nút sao chép giá trị */
  allowCopy?: boolean;
  /** Ánh xạ giá trị thô → chữ hiển thị (type text) */
  valueMap?: Record<string, string>;
  /** Ánh xạ giá trị → nhãn / tông màu (type status). Giá trị không có trong map dùng màu mặc định của StatusBadge */
  statusMap?: Record<string, { label?: string; tone?: Tone }>;
  onCellClick?: (row: T) => void;
};

export type SearchRequest = { maxResultCount: number; skipCount: number; sorting: string };
export type SearchResponse<T> = { totalCount: number; items: T[] };

export type HeaderGroup = {
  title: string;
  /** Chỉ số (trong các cột đang hiển thị) của cột đầu nhóm */
  startColumnIndex: number;
  colspan: number;
};

export type CommonTableHandle<T> = {
  /** Tải lại từ trang 1 (server) / đặt lại phân trang (client) */
  reload: () => void;
  reloadCurrentPage: () => void;
  clearSelection: () => void;
  getSelection: () => T[];
  setSelection: (rows: T[]) => void;
  getData: () => T[];
};

export type CommonTableProps<T> = {
  columns: TableColumn<T>[];
  /** Tên trường (hoặc hàm) định danh duy nhất của dòng. Mặc định "id" */
  rowKey?: keyof T | ((row: T) => string);

  /** Chế độ client: truyền toàn bộ dữ liệu, bảng tự sắp xếp + phân trang */
  data?: T[];
  /** Chế độ server: bảng gọi hàm này mỗi khi đổi trang / sắp xếp / params */
  fetcher?: (req: SearchRequest) => Promise<SearchResponse<T>>;
  /** Tải lại nền theo chu kỳ, giữ trang và bộ lọc; bỏ trống để không tự tải. */
  refreshIntervalMs?: number;
  /** Chế độ server: khi giá trị này đổi (so sánh theo JSON) bảng về trang 1 và tải lại — thường là giá trị bộ lọc đã áp dụng */
  params?: unknown;

  enablePaging?: boolean;
  pageSize?: number;
  defaultSort?: { field: string; order?: 1 | -1 };

  selection?: "none" | "single" | "multiple";
  /** Dòng nào được phép chọn */
  isSelectable?: (row: T) => boolean;
  onSelectionChange?: (rows: T[]) => void;

  onRowClick?: (row: T) => void;
  rowClassName?: (row: T, index: number) => string;

  actions?: RowAction<T>[];
  /** Nhiều hơn 1 hành động thì gộp vào menu "⋯" (mặc định true). false: hiện nút rời từng hành động */
  actionsAsMenu?: boolean;

  headerGroups?: HeaderGroup[];
  /** Cột STT cố định bên trái (mặc định hiện; đặt false để ẩn) */
  showIndex?: boolean;
  minWidth?: number;
  /** Chiều cao tối đa của vùng bảng; vượt thì cuộn và cố định hàng tiêu đề. Mặc định "calc(100vh - 320px)" */
  maxHeight?: number | string | null;
  /** Chiều cao tối thiểu của cả bảng (kể cả khi ít dòng / không có dữ liệu): bảng kéo dài gần hết màn hình, phân trang nằm cuối. Mặc định gần cao bằng màn hình; đặt 0 để co theo nội dung */
  minHeight?: number | string;
  /** Kẻ thêm đường dọc giữa các ô (mặc định không: chỉ kẻ ngang giữa các dòng như các màn hình danh sách phiếu) */
  bordered?: boolean;
  /** Các <tr> chèn vào <tfoot> */
  footer?: ReactNode;
  emptyText?: string;
  /** Dòng phụ dưới `emptyText` khi không có dữ liệu (mặc định gợi ý đổi bộ lọc) */
  emptyHint?: string;
  onLoaded?: (rows: T[]) => void;
  ref?: Ref<CommonTableHandle<T>>;
};

/* ───────────── Tiện ích ───────────── */

const getNested = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((acc, k) => (acc != null && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), obj);

const toDate = (v: unknown): Date | undefined => {
  if (v instanceof Date) return isValid(v) ? v : undefined;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) { const d = parseISO(v); return isValid(d) ? d : undefined; }
  return undefined;
};
/** Ngày/giờ ISO hoặc Date → "dd/MM/yyyy [HH:mm[:ss]]"; chuỗi đã định dạng sẵn giữ nguyên */
export const formatDateValue = (v: unknown, withTime = false, withSeconds = false): string => {
  if (v == null || v === "") return "";
  const d = toDate(v);
  return d ? format(d, withSeconds ? "dd/MM/yyyy HH:mm:ss" : withTime ? "dd/MM/yyyy HH:mm" : "dd/MM/yyyy") : String(v);
};

const isVisible = <T,>(c: TableColumn<T>) => !(typeof c.hide === "function" ? c.hide() : c.hide);
const cellText = <T,>(c: TableColumn<T>, row: T): string => {
  const raw = c.value ? c.value(row) : getNested(row, c.key);
  if (raw == null) return "";
  switch (c.type) {
    case "number": return typeof raw === "number" ? fmtNum(raw) : String(raw);
    case "money": return typeof raw === "number" ? fmtVnd(raw) : String(raw);
    case "date": return formatDateValue(raw);
    case "datetime": return formatDateValue(raw, true);
    case "datetimesec": return formatDateValue(raw, true, true);
    default: return c.valueMap?.[String(raw)] ?? String(raw);
  }
};

function ImageCell({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  const isPlaceholder = broken || !src;
  return (
    <img
      src={isPlaceholder ? placeholderImage : src}
      alt=""
      onError={() => setBroken(true)}
      className={cn(
        isPlaceholder
          ? "h-9 w-auto max-w-11 object-contain mx-auto"
          : "size-10 rounded-lg object-cover mx-auto",
      )}
    />
  );
}

function CopyButton({ text }: { text: string }) {
  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const success = await copyToClipboard(text);
    if (success) {
      toast.success("Đã sao chép");
    } else {
      toast.error("Không thể sao chép");
    }
  };

  return (
    <button type="button" aria-label="Sao chép" title="Sao chép"
      onClick={handleCopy}
      className="ml-1.5 inline-grid size-5 shrink-0 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
      <Copy className="size-3" />
    </button>
  );
}

function Truncated({ text, max }: { text: string; max: number }) {
  if (text.length <= max) return <>{text}</>;
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild><span>{text.slice(0, max)}…</span></TooltipTrigger>
        <TooltipContent className="max-w-sm">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/** Viền ô trong bảng: kẻ dọc + ngang giữa các ô, bỏ viền ở mép trái/phải/trên của bảng. */
const BORDERED = "[&_th]:border [&_td]:border [&_th]:border-border [&_td]:border-border [&_tr>*:first-child]:border-l-0 [&_tr>*:last-child]:border-r-0 [&_thead_tr:first-child>*]:border-t-0";

const stickyHead = "sticky z-20 bg-[#EEF4FD]";
const stickyCell = "sticky z-[2] bg-inherit";

/* ───────────── Component ───────────── */

/**
 * Bảng dữ liệu dùng chung. Cấu hình cột kiểu khai báo (text / number / money / date / datetime / status / image / custom),
 * sắp xếp, phân trang, chọn dòng, hành động cuối dòng, nhóm tiêu đề, cột STT và hành động cố định khi cuộn ngang.
 * Hai chế độ: `data` (client) hoặc `fetcher` (server, phân trang + sắp xếp phía server).
 */
export function CommonTable<T>(props: CommonTableProps<T>) {
  const {
    columns, rowKey = "id" as keyof T, data, fetcher, params, enablePaging = true, defaultSort, selection = "none", isSelectable,
    onSelectionChange, onRowClick, rowClassName, actions, actionsAsMenu = true, headerGroups, showIndex = true, minWidth = 960, maxHeight = "calc(100vh - 320px)", minHeight, bordered = false, footer,
    emptyText, emptyHint, onLoaded, ref, refreshIntervalMs = 0,
  } = props;

  const serverMode = !!fetcher;
  const [sort, setSort] = useState<SortState<Record<string, unknown>>>(defaultSort ? { key: defaultSort.field, dir: (defaultSort.order ?? 1) === 1 ? "asc" : "desc" } : null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(props.pageSize ?? 10);
  const [picked, setPicked] = useState<Record<string, T>>({});
  const [reloadTick, setReloadTick] = useState(0);
  const [remote, setRemote] = useState<{ rows: T[]; total: number }>({ rows: [], total: 0 });
  const [loading, setLoading] = useState(serverMode);
  const [error, setError] = useState(false);

  const paramsKey = useMemo(() => JSON.stringify(params ?? null), [params]);
  const [prevParams, setPrevParams] = useState(paramsKey);
  if (prevParams !== paramsKey) { setPrevParams(paramsKey); setPage(1); }

  const fetcherRef = useRef(fetcher); fetcherRef.current = fetcher;
  const onLoadedRef = useRef(onLoaded); onLoadedRef.current = onLoaded;

  const cols = useMemo(() => columns.filter(isVisible), [columns]);
  const keyOf = useCallback((row: T): string => (typeof rowKey === "function" ? rowKey(row) : String((row as Record<string, unknown>)[rowKey as string])), [rowKey]);
  const sortField = (c: TableColumn<T>) => c.sortField ?? c.key;

  // Server: tải dữ liệu
  useEffect(() => {
    const f = fetcherRef.current;
    if (!f) return;
    let stale = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = (background: boolean) => {
      if (!background) setLoading(true);
      f({ maxResultCount: enablePaging ? pageSize : 1000, skipCount: enablePaging ? (page - 1) * pageSize : 0, sorting: sort ? `${sort.key} ${sort.dir}` : "" })
        .then((r) => { if (!stale) { setError(false); setRemote({ rows: r.items, total: r.totalCount }); onLoadedRef.current?.(r.items); } })
        .catch(() => { if (!stale) { setError(true); setRemote({ rows: [], total: 0 }); } })
        .finally(() => {
          if (stale) return;
          if (!background) setLoading(false);
          if (refreshIntervalMs > 0) schedule();
        });
    };
    const schedule = () => {
      timer = setTimeout(() => {
        if (stale) return;
        if (document.visibilityState === "hidden") schedule();
        else load(true);
      }, refreshIntervalMs);
    };
    setError(false);
    load(false);
    return () => { stale = true; clearTimeout(timer); };
  }, [serverMode, page, pageSize, sort, paramsKey, reloadTick, enablePaging, refreshIntervalMs]);

  // Client: sắp xếp
  const sorted = useMemo(() => {
    if (serverMode) return remote.rows;
    const rows = data ?? [];
    if (!sort) return rows;
    const col = cols.find((c) => sortField(c) === sort.key);
    const val = (r: T) => (col?.value ? col.value(r) : getNested(r, sort.key));
    return rows.slice().sort((a, b) => {
      const av = val(a), bv = val(b);
      const c = typeof av === "number" && typeof bv === "number" ? av - bv : String(av ?? "").localeCompare(String(bv ?? ""), "vi", { numeric: true });
      return sort.dir === "asc" ? c : -c;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverMode, remote.rows, data, sort, cols]);

  const total = serverMode ? remote.total : sorted.length;
  const pageCount = enablePaging ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const safePage = Math.min(page, pageCount);
  const pageRows = serverMode || !enablePaging ? sorted : sorted.slice((safePage - 1) * pageSize, safePage * pageSize);
  const offset = enablePaging ? (safePage - 1) * pageSize : 0;

  const onSort = (k: string) => { setSort((s) => (!s || s.key !== k ? { key: k, dir: "asc" } : s.dir === "asc" ? { key: k, dir: "desc" } : null)); setPage(1); };

  // Chọn dòng
  const commitPicked = (next: Record<string, T>) => { setPicked(next); onSelectionChange?.(Object.values(next)); };
  const selectable = (r: T) => (isSelectable ? isSelectable(r) : true);
  const toggleRow = (r: T) => {
    const k = keyOf(r);
    if (selection === "single") return commitPicked(picked[k] ? {} : { [k]: r });
    const next = { ...picked };
    if (next[k]) delete next[k]; else next[k] = r;
    commitPicked(next);
  };
  const selectableRows = pageRows.filter(selectable);
  const allChecked = selectableRows.length > 0 && selectableRows.every((r) => picked[keyOf(r)]);
  const someChecked = selectableRows.some((r) => picked[keyOf(r)]);
  const toggleAll = () => {
    const next = { ...picked };
    selectableRows.forEach((r) => { if (allChecked) delete next[keyOf(r)]; else next[keyOf(r)] = r; });
    commitPicked(next);
  };

  useImperativeHandle(ref, () => ({
    reload: () => { setPage(1); setReloadTick((t) => t + 1); },
    reloadCurrentPage: () => setReloadTick((t) => t + 1),
    clearSelection: () => commitPicked({}),
    getSelection: () => Object.values(picked),
    setSelection: (rows) => commitPicked(Object.fromEntries(rows.map((r) => [keyOf(r), r]))),
    getData: () => pageRows,
  }));

  const rowActions = (r: T) => (actions ?? []).filter((a) => !a.hide?.(r));
  const hasActions = (actions?.length ?? 0) > 0;
  const colCount = cols.length + (selection !== "none" ? 1 : 0) + (showIndex ? 1 : 0) + (hasActions ? 1 : 0);

  const renderCell = (c: TableColumn<T>, r: T, i: number): ReactNode => {
    if (c.render) return c.render(r, i);
    const text = cellText(c, r);
    if (c.type === "image") return <ImageCell src={text} />;
    if (c.type === "status") {
      const raw = String(c.value ? c.value(r) : getNested(r, c.key) ?? "");
      const m = c.statusMap?.[raw];
      return raw ? <StatusBadge status={m?.label ?? raw} {...(m?.tone ? { tone: m.tone } : {})} /> : null;
    }
    const body = c.maxLength ? <Truncated text={text} max={c.maxLength} /> : text;
    const numeric = c.type === "number" || c.type === "money";
    return (
      <span className={cn("inline-flex items-center", (numeric || c.type === "date" || c.type === "datetime") && "num", (c.type === "date" || c.type === "datetime") && !c.primary && "text-muted-foreground", c.primary ? "num font-medium text-primary" : c.bold && "font-semibold")}>
        {body}
        {c.allowCopy && text && <CopyButton text={text} />}
      </span>
    );
  };
  const alignOf = (c: TableColumn<T>) => c.align ?? (c.type === "number" || c.type === "money" ? "right" : "left");

  // Tiêu đề (1 hoặc 2 hàng nếu có nhóm)
  const groupAt = (idx: number) => headerGroups?.find((g) => g.startColumnIndex === idx);
  const inGroup = (idx: number) => headerGroups?.some((g) => idx >= g.startColumnIndex && idx < g.startColumnIndex + g.colspan) ?? false;
  const grouped = !!headerGroups?.length;
  const headCell = (c: TableColumn<T>, rowSpan?: number) => {
    const align = alignOf(c);
    const common = { align, className: cn(c.headerClassName, rowSpan && "border-b border-border/70"), ...(rowSpan ? { rowSpan } : {}) } as const;
    return c.sortable === false
      ? <Th key={c.key} {...common}>{c.title}</Th>
      : <SortableHead<Record<string, unknown>> key={c.key} label={c.title} k={sortField(c)} sort={sort} onSort={onSort} {...common} />;
  };
  const leadingHead = (rowSpan?: number) => (
    <>
      {selection !== "none" && (
        <Th className="w-10" {...(rowSpan ? { rowSpan } : {})}>
          {selection === "multiple" && <Checkbox aria-label="Chọn tất cả" checked={allChecked ? true : someChecked ? "indeterminate" : false} onCheckedChange={toggleAll} disabled={selectableRows.length === 0} />}
        </Th>
      )}
      {showIndex && <Th align="center" className={cn("w-16", stickyHead, "left-0")} {...(rowSpan ? { rowSpan } : {})}>STT</Th>}
    </>
  );
  const trailingHead = (rowSpan?: number) => hasActions && <Th className={cn("w-16", stickyHead, "right-0")} {...(rowSpan ? { rowSpan } : {})}><span className="sr-only">Thao tác</span></Th>;

  return (
    <div className="flex flex-col" style={{ minHeight }}>
      <div className={cn("flex flex-1 flex-col [&_thead_tr]:border-b [&_thead_tr]:border-border/70", bordered && BORDERED)}>
      <DataTable minWidth={minWidth} {...(maxHeight != null ? { maxHeight } : {})}>
        <thead>
          {grouped ? (
            <>
              <tr>
                {leadingHead(2)}
                {cols.map((c, idx) => {
                  const g = groupAt(idx);
                  if (g) return <Th key={`g-${idx}`} colSpan={g.colspan} align="center" className="border-b border-border/70">{g.title}</Th>;
                  return inGroup(idx) ? null : headCell(c, 2);
                })}
                {trailingHead(2)}
              </tr>
              <tr>{cols.map((c, idx) => (inGroup(idx) ? headCell(c) : null))}</tr>
            </>
          ) : (
            <tr>{leadingHead()}{cols.map((c) => headCell(c))}{trailingHead()}</tr>
          )}
        </thead>
        <tbody className={cn(loading && "opacity-60 transition-opacity")}>
          {error || pageRows.length === 0 ? null : pageRows.map((r, i) => {
            const k = keyOf(r);
            const acts = rowActions(r);
            return (
              <tr key={k} onClick={() => onRowClick?.(r)} data-state={picked[k] ? "selected" : undefined}
                className={cn("group", onRowClick && "cursor-pointer", picked[k] && "bg-primary-soft", rowClassName?.(r, i))}>
                {selection !== "none" && (
                  <td className="w-10" onClick={(e) => e.stopPropagation()}>
                    {selectable(r) && <Checkbox aria-label="Chọn dòng" checked={!!picked[k]} onCheckedChange={() => toggleRow(r)} />}
                  </td>
                )}
                {showIndex && <td className={cn("num w-16 text-center text-muted-foreground", stickyCell, "left-0")}>{offset + i + 1}</td>}
                {cols.map((c) => {
                  const extra = typeof c.cellClassName === "function" ? c.cellClassName(r) : c.cellClassName;
                  return (
                    <td key={c.key} onClick={c.onCellClick ? (e) => { e.stopPropagation(); c.onCellClick?.(r); } : undefined}
                      className={cn(
                        alignOf(c) === "right" && "text-right",
                        alignOf(c) === "center" && "text-center",
                        c.onCellClick && "cursor-pointer text-primary hover:underline",
                        extra,
                      )}>
                      {renderCell(c, r, offset + i)}
                    </td>
                  );
                })}
                {hasActions && (
                  <td className={cn("w-16 text-right", stickyCell, "right-0")} onClick={(e) => e.stopPropagation()}>
                    <RowActionCell actions={acts} row={r} asMenu={actionsAsMenu} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        {footer && <tfoot>{footer}</tfoot>}
      </DataTable>
      {(error || pageRows.length === 0) && (
        <div className="grid flex-1 place-items-center px-4 py-10 text-center">
          {error ? (
            <div>
              <p className="font-medium text-destructive">Không tải được dữ liệu</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadTick((t) => t + 1)}><RotateCcw className="size-3.5" />Thử lại</Button>
            </div>
          ) : loading ? (
            <div className="text-muted-foreground"><Loader2 className="mx-auto size-5 animate-spin" /><span className="sr-only">Đang tải</span></div>
          ) : (
            <EmptyState className="p-0" title={emptyText ?? "Không tìm thấy dữ liệu phù hợp"} hint={emptyHint ?? "Thử thay đổi từ khóa hoặc bộ lọc."} />
          )}
        </div>
      )}
      </div>
      {enablePaging && total > 0 && <TablePagination page={safePage} pageCount={pageCount} total={total} pageSize={pageSize} setPage={setPage} setPageSize={(n) => { setPageSize(n); setPage(1); }} />}
    </div>
  );
}

function RowActionCell<T>({ actions, row, asMenu }: { actions: RowAction<T>[]; row: T; asMenu: boolean }) {
  if (actions.length === 0) return null;
  const btn = (a: RowAction<T>) => (
    <Button key={a.key ?? a.label} variant="ghost" size="icon" className={cn("size-8", a.variant === "destructive" && "text-destructive hover:text-destructive")}
      title={a.label} aria-label={a.label} disabled={a.disabled?.(row) ?? false} onClick={() => a.onClick(row)}>
      {a.icon ?? <MoreHorizontal />}
    </Button>
  );
  if (actions.length === 1 || !asMenu) return <div className="flex justify-end gap-1">{actions.map(btn)}</div>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="grid size-8 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Thao tác">
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {actions.map((a) => (
          <DropdownMenuItem key={a.key ?? a.label} disabled={a.disabled?.(row) ?? false} onClick={() => a.onClick(row)} className={cn("cursor-pointer", a.variant === "destructive" && "text-destructive focus:text-destructive")}>
            {a.icon}{a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
