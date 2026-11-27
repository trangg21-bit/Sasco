import type { SearchRequest } from "@/components/common";

/** Kết quả phân trang của backend (`/api/rfid`, `/api/label-templates`…). */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Dựng query string, bỏ giá trị rỗng / undefined / null. */
export function toQuery(params: Record<string, unknown>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    q.set(key, String(value));
  }
  const text = q.toString();
  return text ? `?${text}` : "";
}

/** Đổi yêu cầu của CommonTable (skipCount / maxResultCount) sang `page` / `pageSize` của backend. */
export const pageOf = (req: SearchRequest) => ({
  page: Math.floor(req.skipCount / req.maxResultCount) + 1,
  pageSize: req.maxResultCount,
});
