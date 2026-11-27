import { z } from "zod";

export const DASHBOARD_RANGES = [7, 14] as const;
export const DEFAULT_RANGE_DAYS = 7;
/** Khoảng tùy chọn tối đa (đủ cho một năm, kể cả năm nhuận). */
export const MAX_RANGE_DAYS = 366;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ (yyyy-MM-dd)")
  .refine(v => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "Ngày không hợp lệ")
  .optional().or(z.literal("").transform(() => undefined));

/** Khoảng thời gian của biểu đồ: hoặc `days` (7 / 14 ngày gần nhất), hoặc cả `dateFrom` và `dateTo`. Bỏ trống = 7 ngày. */
export const overviewQuery = z.object({
  warehouseId: z.string().uuid("Mã định danh không hợp lệ").optional().or(z.literal("").transform(() => undefined)),
  days: z.coerce.number().int().refine(v => (DASHBOARD_RANGES as readonly number[]).includes(v), "Chỉ hỗ trợ 7 hoặc 14 ngày").optional()
    .or(z.literal("").transform(() => undefined)),
  dateFrom: isoDate,
  dateTo: isoDate,
}).superRefine((q, ctx) => {
  if (!q.dateFrom && !q.dateTo) return;
  if (q.days !== undefined) return void ctx.addIssue({ code: "custom", message: "Chỉ chọn số ngày hoặc khoảng ngày, không chọn cả hai" });
  if (!q.dateFrom || !q.dateTo) return void ctx.addIssue({ code: "custom", message: "Cần chọn cả từ ngày và đến ngày" });
  if (q.dateFrom > q.dateTo) return void ctx.addIssue({ code: "custom", message: "Từ ngày không được sau đến ngày" });
  const span = (Date.parse(`${q.dateTo}T00:00:00Z`) - Date.parse(`${q.dateFrom}T00:00:00Z`)) / 86_400_000 + 1;
  if (span > MAX_RANGE_DAYS) ctx.addIssue({ code: "custom", message: `Khoảng thời gian tối đa ${MAX_RANGE_DAYS} ngày` });
});

export type OverviewQuery = z.infer<typeof overviewQuery>;
