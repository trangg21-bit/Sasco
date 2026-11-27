import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DASHBOARD_REFETCH_MS, DashboardQueryKey } from "@/constants/dashboard.constants";
import { dashboardService } from "@/services/dashboard.service";
import type { DashboardOverviewParams } from "@/types/dashboard.types";

export function useDashboardOverview(params: DashboardOverviewParams, enabled: boolean) {
  return useQuery({
    queryKey: [DashboardQueryKey.Overview, params],
    queryFn: () => dashboardService.overview(params),
    enabled,
    // Giữ số liệu cũ khi đổi khoảng thời gian để trang không nháy trống
    placeholderData: keepPreviousData,
    refetchInterval: DASHBOARD_REFETCH_MS,
  });
}

export function useDashboardNotifications(enabled: boolean) {
  return useQuery({
    queryKey: [DashboardQueryKey.Notifications],
    queryFn: () => dashboardService.notifications(),
    enabled,
    refetchInterval: DASHBOARD_REFETCH_MS,
  });
}
