import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import type { Option, OptionValue } from "./types";

type Base = {
  /** Danh sách tĩnh. Với loadOptions, đây là danh sách hạt giống (để hiện nhãn của giá trị đã chọn). */
  options?: Option[] | undefined;
  /** Tải tùy chọn theo từ khóa (lazy / tìm kiếm phía server). Được debounce 300ms. */
  loadOptions?: ((search: string) => Promise<Option[]>) | undefined;
  placeholder?: string | undefined;
  searchPlaceholder?: string | undefined;
  /** Hiện ô tìm kiếm. Mặc định: tự bật khi có loadOptions hoặc > 8 tùy chọn. */
  searchable?: boolean | undefined;
  clearable?: boolean | undefined;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  id?: string | undefined;
  className?: string | undefined;
  /** "sm": thấp 32px, dùng trong ô bảng */
  size?: "sm" | "md" | undefined;
  /** Tô màu chữ + viền chính khi đã chọn (kiểu ô lọc trên thanh công cụ) */
  highlight?: boolean | undefined;
  /** Chữ hiển thị khi nhiều hơn `maxTags` giá trị được chọn (multi) */
  selectedLabel?: ((count: number) => string) | undefined;
};

export type ComboSelectProps = Base &
  (
    | { multiple?: false | undefined; value?: OptionValue | null | undefined; onChange: (v: OptionValue | null) => void }
    | { multiple: true; value?: OptionValue[] | undefined; onChange: (v: OptionValue[]) => void }
  );

/**
 * Ô chọn dùng chung (single / multi, tìm kiếm, xóa, tải bất đồng bộ).
 * Thay cho p-dropdown / p-multiSelect của bản Angular.
 */
export function ComboSelect(props: ComboSelectProps) {
  const { options = [], loadOptions, placeholder = "Chọn…", searchPlaceholder = "Tìm kiếm…", clearable = true, disabled, invalid, id, className, selectedLabel } = props;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [remote, setRemote] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const known = useRef(new Map<OptionValue, string>());
  options.forEach((o) => known.current.set(o.value, o.label));

  // Tải bất đồng bộ (debounce 300ms, bỏ kết quả cũ nếu từ khóa đã đổi)
  useEffect(() => {
    if (!open || !loadOptions) return;
    let stale = false;
    setLoading(true);
    const t = setTimeout(() => {
      loadOptions(search)
        .then((r) => { if (!stale) { r.forEach((o) => known.current.set(o.value, o.label)); setRemote(r); } })
        .catch(() => { if (!stale) setRemote([]); })
        .finally(() => { if (!stale) setLoading(false); });
    }, search ? 300 : 0);
    return () => { stale = true; clearTimeout(t); };
  }, [open, search, loadOptions]);

  const list = loadOptions ? remote : options;
  const searchable = props.searchable ?? (!!loadOptions || options.length > 8);
  const selected: OptionValue[] = props.multiple ? (props.value ?? []) : props.value != null && props.value !== "" ? [props.value] : [];
  const labelOf = (v: OptionValue) => known.current.get(v) ?? String(v);

  const toggle = (v: OptionValue) => {
    if (props.multiple) {
      const cur = props.value ?? [];
      props.onChange(cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
    } else {
      props.onChange(props.value === v ? (clearable ? null : v) : v);
      setOpen(false);
    }
  };
  const clear = () => (props.multiple ? props.onChange([]) : props.onChange(null));

  const text = useMemo(() => {
    if (selected.length === 0) return null;
    if (!props.multiple) return labelOf(selected[0]!);
    return selected.length <= 2 ? selected.map(labelOf).join(", ") : (selectedLabel?.(selected.length) ?? `Đã chọn ${selected.length}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.join("|"), props.multiple, remote, options]);

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(""); }}>
      <div className={cn("relative", className)}>
        <PopoverTrigger asChild>
          <button
            type="button" id={id} disabled={disabled} role="combobox" aria-expanded={open} aria-invalid={invalid || undefined}
            className={cn(
              props.size === "sm" ? "h-8 text-xs" : "h-10 text-xs",
              "flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-full border border-slate-200/90 bg-white px-3.5 py-2 text-left font-medium text-slate-700 shadow-2xs hover:border-slate-300 hover:bg-slate-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary transition-all duration-200 cursor-pointer",
              clearable && selected.length > 0 ? "pr-14" : "pr-8",
              "disabled:cursor-not-allowed disabled:opacity-50",
              selected.length > 0 && "border-primary/60 bg-blue-50/30 text-primary font-semibold shadow-xs",
              selected.length > 0 && props.highlight && "text-primary",
              invalid && "border-destructive focus-visible:ring-destructive",
            )}
          >
            <span className={cn("truncate", text == null && "text-muted-foreground")}>{text ?? placeholder}</span>
          </button>
        </PopoverTrigger>
        <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 text-muted-foreground">
          {clearable && selected.length > 0 && !disabled && (
            <button
              type="button"
              aria-label="Bỏ chọn"
              onClick={(e) => {
                e.stopPropagation();
                clear();
              }}
              className="pointer-events-auto rounded p-0.5 hover:text-foreground cursor-pointer transition-colors"
            >
              <X className="size-3.5" />
            </button>
          )}
          <ChevronDown className={cn("size-4 shrink-0 opacity-50 transition-transform", open && "rotate-180")} />
        </div>
      </div>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-56 p-0">
        <Command shouldFilter={!loadOptions}>
          {searchable && <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />}
          <CommandList>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Đang tải…</div>
            ) : (
              <CommandEmpty>Không có dữ liệu</CommandEmpty>
            )}
            <CommandGroup>
              {!loading && list.filter((o) => !o.hidden).map((o) => {
                const on = selected.includes(o.value);
                return (
                  <CommandItem key={String(o.value)} value={`${o.label} ${o.value}`} {...(o.disabled ? { disabled: true } : {})} onSelect={() => toggle(o.value)}>
                    <Check className={cn("mr-2 size-4 text-primary", on ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{o.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
