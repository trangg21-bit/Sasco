import { PeriodMode } from "@/lib/dashboard-period";
import { DashboardAttentionStatus } from "@/types/dashboard.types";

export enum DashboardApi {
  Overview = "/dashboard/overview",
  Notifications = "/dashboard/notifications",
}

export enum DashboardQueryKey {
  Overview = "dashboard-overview",
  Notifications = "dashboard-notifications",
}

/** Nhãn các cách chọn khoảng thời gian của biểu đồ nhập / xuất. */
export const PERIOD_MODE_LABEL: Record<PeriodMode, string> = {
  [PeriodMode.Last7Days]: "7 ngày gần nhất",
  [PeriodMode.Last14Days]: "14 ngày gần nhất",
  [PeriodMode.Month]: "Theo tháng",
  [PeriodMode.Year]: "Theo năm",
  [PeriodMode.Custom]: "Tùy chọn (từ ngày - đến ngày)",
};

/** Nhãn hiển thị khớp `StatusBadge`. */
export const ATTENTION_STATUS_LABEL: Record<DashboardAttentionStatus, string> = {
  [DashboardAttentionStatus.Out]: "Hết hàng",
  [DashboardAttentionStatus.Low]: "Sắp hết",
};

/** Làm mới số liệu mỗi 60 giây. */
export const DASHBOARD_REFETCH_MS = 60_000;
