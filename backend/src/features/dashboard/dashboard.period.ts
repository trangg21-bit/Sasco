import { DEFAULT_RANGE_DAYS, OverviewQuery } from "./dto/dashboard.dto";
import { Granularity } from "./entities/dashboard.entity";

const DAY_MS = 86_400_000;
/** Quá ngưỡng này thì gom theo tháng để biểu đồ không quá dày. */
const MAX_DAILY_SPAN = 92;
const TIME_ZONE = "Asia/Ho_Chi_Minh";

export interface Period { dateFrom: string; dateTo: string; granularity: Granularity }

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Ngày hôm nay (yyyy-MM-dd) theo giờ Việt Nam. */
export const todayVn = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

/** Khoảng thời gian cần xem: khoảng ngày tùy chọn, hoặc `days` ngày gần nhất (mặc định 14). */
export function resolvePeriod(query: Pick<OverviewQuery, "days" | "dateFrom" | "dateTo">, now = new Date()): Period {
  const dateTo = query.dateTo ?? todayVn(now);
  const dateFrom = query.dateFrom ?? iso(Date.parse(`${dateTo}T00:00:00Z`) - ((query.days ?? DEFAULT_RANGE_DAYS) - 1) * DAY_MS);
  const span = (Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) / DAY_MS + 1;
  return { dateFrom, dateTo, granularity: span > MAX_DAILY_SPAN ? "month" : "day" };
}
