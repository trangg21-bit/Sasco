import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

const tints = [
  "bg-primary-soft text-primary",
  "bg-success-soft text-success",
  "bg-warning-soft text-warning",
  "bg-info-soft text-info",
  "bg-danger-soft text-destructive",
];
const hash = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
const initials = (name: string) =>
  name
    .replace(/^(Công ty|CTCP|TNHH|Cty)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** Avatar chữ viết tắt kèm tên, dùng trong bảng Nhà cung cấp / Người dùng. */
export function NameCell({ name, sub }: { name: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold",
          tints[hash(name) % tints.length],
        )}
      >
        {initials(name)}
      </span>
      <div className="min-w-0">
        <p className="truncate font-medium">{name}</p>
        {sub && <p className="num truncate text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  );
}

/** Ô ảnh thu nhỏ sản phẩm: hiển thị ảnh thật nếu có, ngược lại dùng biểu tượng theo nhóm. */
export function ProductCell({ name, sku, image }: { name: string; sku: string; image?: string | null }) {
  return (
    <div className="flex items-center gap-3">
      {image ? (
        <img
          src={image}
          alt={name}
          className="size-10 shrink-0 rounded-xl object-cover border border-border/70 bg-muted"
        />
      ) : (
        <span
          className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tints[hash(sku) % 4])}
        >
          <Package className="size-5" />
        </span>
      )}
      <p className="truncate font-medium">{name}</p>
    </div>
  );
}

/** Ảnh thu nhỏ sản phẩm cho cột bảng riêng biệt (hiển thị ảnh thật nếu có, ngược lại dùng biểu tượng theo mã sản phẩm). */
export function ProductThumbnail({ name, sku, image }: { name: string; sku: string; image?: string | null }) {
  if (image) {
    return (
      <img
        src={image}
        alt={name}
        title={name}
        className="size-10 shrink-0 rounded-xl object-cover border border-border/70 bg-muted shadow-2xs"
      />
    );
  }
  return (
    <span
      className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tints[hash(sku) % 4])}
      title={name}
    >
      <Package className="size-5" />
    </span>
  );
}
