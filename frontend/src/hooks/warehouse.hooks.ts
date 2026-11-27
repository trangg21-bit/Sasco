import { useQuery } from "@tanstack/react-query";
import { WarehouseQueryKey, type WarehouseRoute } from "@/constants/warehouse.constants";
import { api } from "@/lib/admin-api";
import type { AssignedWarehouse } from "@/types/warehouse.types";

const STALE_MS = 5 * 60_000;

/** Kho đang hoạt động mà người dùng được gán (cho ô chọn kho). */
export function useAssignedWarehouses(route: WarehouseRoute, enabled: boolean) {
  return useQuery({
    queryKey: [WarehouseQueryKey.Assigned, route],
    queryFn: () => api<AssignedWarehouse[]>(route),
    enabled,
    staleTime: STALE_MS,
  });
}
