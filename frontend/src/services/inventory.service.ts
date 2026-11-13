import type { FilterValues } from "@/components/common";
import { BalanceFilterKey, InventoryApi, MovementFilterKey } from "@/constants/inventory.constants";
import { api } from "@/lib/admin-api";
import { toQuery, type Page } from "@/lib/paged";
import type { InventoryBalance, InventoryMovement } from "@/types/inventory.types";

interface ListParams {
  warehouseId?: unknown;
  skuId?: unknown;
  /** "tênCột asc|desc" — lấy từ SearchRequest.sorting của CommonTable */
  sorting?: string;
  page?: number;
  pageSize?: number;
}

export interface BalanceListParams extends ListParams {
  inStock?: unknown;
}

export interface MovementListParams extends ListParams {
  type?: unknown;
  dateFrom?: unknown;
  dateTo?: unknown;
}

/** Giá trị của FilterBar → tham số API. */
export const toBalanceListParams = (filters: FilterValues): BalanceListParams => ({
  warehouseId: filters[BalanceFilterKey.Warehouse],
  skuId: filters[BalanceFilterKey.SkuId],
  inStock: filters[BalanceFilterKey.InStock],
});

/** Giá trị của FilterBar → tham số API (khoảng ngày `min…/max…` → `dateFrom/dateTo`). */
export const toMovementListParams = (filters: FilterValues): MovementListParams => ({
  warehouseId: filters[MovementFilterKey.Warehouse],
  skuId: filters[MovementFilterKey.SkuId],
  type: filters[MovementFilterKey.Type],
  dateFrom: filters[MovementFilterKey.DateFrom],
  dateTo: filters[MovementFilterKey.DateTo],
});

/** Các lời gọi API tồn kho (chỉ đọc). Tồn tự cập nhật khi hoàn tất phiếu nhập. */
export const inventoryService = {
  balances: (params: BalanceListParams) => api<Page<InventoryBalance>>(`${InventoryApi.Balances}${toQuery({ ...params })}`),
  movements: (params: MovementListParams) => api<Page<InventoryMovement>>(`${InventoryApi.Movements}${toQuery({ ...params })}`),
};
