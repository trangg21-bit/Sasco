import { DashboardApi } from "@/constants/dashboard.constants";
import { api } from "@/lib/admin-api";
import { toQuery } from "@/lib/paged";
import type { DashboardNotification, DashboardOverview, DashboardOverviewParams } from "@/types/dashboard.types";

export const dashboardService = {
  overview: (params: DashboardOverviewParams) => api<DashboardOverview>(`${DashboardApi.Overview}${toQuery({ ...params })}`),
  notifications: () => api<DashboardNotification[]>(DashboardApi.Notifications),
};
