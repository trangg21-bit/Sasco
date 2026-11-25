import { useState } from "react";
import { cn } from "@/lib/utils";
import placeholderImage from "@/assets/product-placeholder.png";

export { placeholderImage };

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

/** Ô ảnh thu nhỏ sản phẩm: hiển thị ảnh thật nếu có, ngược lại dùng ảnh mặc định khi không có ảnh hoặc lỗi tải. */
export function ProductCell({
  name,
  sku,
  image,
  className,
}: {
  name: string;
  sku?: string | undefined;
  image?: string | null | undefined;
  className?: string | undefined;
}) {
  const trimmed = image?.trim();
  const validImage = trimmed && trimmed !== "null" && trimmed !== "undefined" ? trimmed : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isFailed = Boolean(validImage && failedSrc === validImage);
  const isPlaceholder = !validImage || isFailed;
  const src = isPlaceholder ? placeholderImage : validImage;

  return (
    <div className="flex items-center gap-3">
      <img
        src={src}
        alt={name}
        title={name}
        onError={() => {
          if (validImage) {
            setFailedSrc(validImage);
          }
        }}
        className={cn(
          isPlaceholder
            ? "h-9 w-auto max-w-11 object-contain"
            : "size-10 shrink-0 rounded-lg object-cover",
          className,
        )}
      />
      <p className="truncate font-medium">{name}</p>
    </div>
  );
}

/** Ảnh thu nhỏ sản phẩm cho cột bảng riêng biệt (hiển thị ảnh thật nếu có, ngược lại dùng ảnh mặc định khi không có ảnh hoặc lỗi tải). */
export function ProductThumbnail({
  name,
  sku,
  image,
  className,
}: {
  name: string;
  sku?: string | undefined;
  image?: string | null | undefined;
  className?: string | undefined;
}) {
  const trimmed = image?.trim();
  const validImage = trimmed && trimmed !== "null" && trimmed !== "undefined" ? trimmed : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isFailed = Boolean(validImage && failedSrc === validImage);
  const isPlaceholder = !validImage || isFailed;
  const src = isPlaceholder ? placeholderImage : validImage;

  return (
    <img
      src={src}
      alt={name}
      title={name}
      onError={() => {
        if (validImage) {
          setFailedSrc(validImage);
        }
      }}
      className={cn(
        isPlaceholder
          ? "h-9 w-auto max-w-11 object-contain mx-auto"
          : "size-10 shrink-0 rounded-lg object-cover mx-auto",
        className,
      )}
    />
  );
}
