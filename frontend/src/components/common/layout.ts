import type { CSSProperties } from "react";
import type { FieldLayout } from "./types";

/** Sắp xếp field theo layout.row rồi layout.order (ổn định với field không khai báo). */
export function sortByLayout<T extends { layout?: FieldLayout | undefined }>(fields: T[]): T[] {
  return fields
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.layout?.row ?? 0) - (b.f.layout?.row ?? 0) || (a.f.layout?.order ?? 0) - (b.f.layout?.order ?? 0) || a.i - b.i)
    .map((x) => x.f);
}

/**
 * Props cho một ô trong lưới 12 cột: mặc định full-width trên mobile,
 * từ `md` trở lên chiếm `responsive.md ?? columns` cột.
 */
export function gridItemProps(layout?: FieldLayout): { className: string; style: CSSProperties } {
  const clamp = (n: number | undefined) => Math.min(12, Math.max(1, n ?? 12));
  const span = clamp(layout?.responsive?.md ?? layout?.columns);
  return {
    className: "col-span-12 md:[grid-column:span_var(--span)_/_span_var(--span)]",
    style: { "--span": span } as CSSProperties,
  };
}

export const GRID_CLASS = "grid grid-cols-12 gap-x-4 gap-y-4";

/** Chiều rộng tối đa của mọi hộp thoại (form, xem chi tiết, import…) để các modal đồng nhất. */
export const MODAL_WIDTH_CLASS = "max-w-5xl";
