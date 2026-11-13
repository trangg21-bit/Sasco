import { z } from "zod";

/** Tham số phân trang của query string (chuỗi được ép sang số). */
export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

/** Query string rỗng (`?q=`) coi như không truyền. */
export const optionalText = (max = 100) =>
  z.string().trim().max(max).optional().transform(v => v || undefined);

/** Tham số sắp xếp của query string, dạng "tênCột asc|desc" (vd. "createdAt desc"). */
export const sortingQuery = z.string().trim().max(60).optional().transform(v => v || undefined);

/**
 * Dựng mệnh đề ORDER BY an toàn từ `sorting` của client: chỉ nhận cột có trong `allowed` (tên cột client → biểu thức SQL).
 * Một cột có thể gồm nhiều biểu thức (phân tách bằng dấu phẩy). Cột lạ / sai định dạng thì dùng `fallback`.
 */
export function orderBy(sorting: string | undefined, allowed: Record<string, string>, fallback: string): string {
  const match = /^([A-Za-z][A-Za-z0-9_]*)\s+(asc|desc)$/i.exec(sorting?.trim() ?? "");
  const expression = match ? allowed[match[1]!] : undefined;
  if (!match || !expression) return fallback;
  const dir = match[2]!.toUpperCase();
  return expression.split(",").map(e => `${e.trim()} ${dir} NULLS LAST`).join(", ");
}

export interface Page<T> { items: T[]; total: number; page: number; pageSize: number }

export const offsetOf = (page: number, pageSize: number) => (page - 1) * pageSize;

/** Escape `%`, `_`, `\` để dùng an toàn trong `ILIKE '%…%'`. */
export const likeContains = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
