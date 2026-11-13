import { cn } from "@/lib/utils";

export function StatusTabs({
  value,
  onChange,
  options,
  counts,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  counts: Record<string, number>;
}) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-border px-4">
      {["all", ...options].map((o) => (
        <button
          key={o}
          role="tab"
          aria-selected={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === o
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {o === "all" ? "Tất cả" : o}
          <span
            className={cn(
              "num rounded-full px-1.5 text-[11px]",
              value === o ? "bg-primary-soft" : "bg-muted",
            )}
          >
            {o === "all" ? Object.values(counts).reduce((a, b) => a + b, 0) : (counts[o] ?? 0)}
          </span>
        </button>
      ))}
    </div>
  );
}

export const countBy = <T,>(rows: T[], f: (r: T) => string) =>
  rows.reduce<Record<string, number>>((m, r) => {
    m[f(r)] = (m[f(r)] ?? 0) + 1;
    return m;
  }, {});
export const nextCode = (prefix: string, codes: string[]) => {
  const max = Math.max(
    0,
    ...codes.filter((c) => c.startsWith(prefix)).map((c) => Number(c.split("-").pop())),
  );
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
};
