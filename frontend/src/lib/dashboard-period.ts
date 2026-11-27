import { endOfMonth, format } from "date-fns";
import type { DashboardOverviewParams } from "@/types/dashboard.types";

/** Cách chọn khoảng thời gian cho biểu đồ nhập / xuất. */
export enum PeriodMode {
  Last7Days = "7d",
  Last14Days = "14d",
  Month = "month",
  Year = "year",
  Custom = "custom",
}

export interface Period {
  mode: PeriodMode;
  /** 1–12, dùng khi `mode` là Month */
  month: number;
  /** Dùng khi `mode` là Month hoặc Year */
  year: number;
  /** yyyy-MM-dd, dùng khi `mode` là Custom */
  from: string | null;
  to: string | null;
}

/** Số năm gần nhất cho ô chọn năm. */
export const YEAR_CHOICES = 6;

const iso = (d: Date) => format(d, "yyyy-MM-dd");

export const defaultPeriod = (now = new Date()): Period => ({
  mode: PeriodMode.Last7Days,
  month: now.getMonth() + 1,
  year: now.getFullYear(),
  from: null,
  to: null,
});

/** Các tháng được chọn trong năm: năm hiện tại chỉ đến tháng hiện tại (không có dữ liệu tương lai). */
export const monthChoices = (year: number, now = new Date()) =>
  Array.from({ length: year === now.getFullYear() ? now.getMonth() + 1 : 12 }, (_, i) => i + 1);

export const yearChoices = (now = new Date()) =>
  Array.from({ length: YEAR_CHOICES }, (_, i) => now.getFullYear() - i);

/**
 * Tham số gọi API cho khoảng đã chọn. Tháng / năm hiện tại cắt tại hôm nay.
 * Trả null khi khoảng tùy chọn chưa đủ hoặc sai (chưa chọn đủ ngày, từ ngày sau đến ngày).
 */
export function periodParams(p: Period, now = new Date()): Pick<DashboardOverviewParams, "days" | "dateFrom" | "dateTo"> | null {
  const today = iso(now);
  const clamp = (to: string) => (to > today ? today : to);
  switch (p.mode) {
    case PeriodMode.Last7Days:
      return { days: 7 };
    case PeriodMode.Last14Days:
      return { days: 14 };
    case PeriodMode.Month: {
      const first = new Date(p.year, p.month - 1, 1);
      return { dateFrom: iso(first), dateTo: clamp(iso(endOfMonth(first))) };
    }
    case PeriodMode.Year:
      return { dateFrom: `${p.year}-01-01`, dateTo: clamp(`${p.year}-12-31`) };
    case PeriodMode.Custom:
      return p.from && p.to && p.from <= p.to ? { dateFrom: p.from, dateTo: p.to } : null;
  }
}
