import type { Tone } from "@/components/app/StatusBadge";
import { MovementType } from "@/types/inventory.types";

export enum InventoryApi {
  Balances = "/inventory/balances",
  Movements = "/inventory/movements",
}

export enum InventoryTab {
  Balances = "balances",
  Movements = "movements",
}

export const INVENTORY_TAB_LABEL: Record<InventoryTab, string> = {
  [InventoryTab.Balances]: "Tồn hiện tại",
  [InventoryTab.Movements]: "Lịch sử biến động",
};

/** Khóa ô lọc tồn hiện tại. */
export enum BalanceFilterKey {
  Warehouse = "warehouseId",
  SkuId = "skuId",
  InStock = "inStock",
}

/** Khóa ô lọc lịch sử biến động. `Date` là khoảng ngày nên FilterBar lưu ở `min…` / `max…`. */
export enum MovementFilterKey {
  Warehouse = "warehouseId",
  SkuId = "skuId",
  Type = "type",
  Date = "date",
  DateFrom = "minDate",
  DateTo = "maxDate",
}

export const MOVEMENT_TYPE_LABEL: Record<MovementType, string> = {
  [MovementType.Receipt]: "Nhập kho",
  [MovementType.Issue]: "Xuất kho",
  [MovementType.Transfer]: "Điều chuyển",
  [MovementType.Adjust]: "Điều chỉnh",
};

export const MOVEMENT_TYPE_TONE: Record<MovementType, Tone> = {
  [MovementType.Receipt]: "success",
  [MovementType.Issue]: "warning",
  [MovementType.Transfer]: "brand",
  [MovementType.Adjust]: "neutral",
};

export const MOVEMENT_TYPE_MAP = Object.fromEntries(
  Object.values(MovementType).map((t) => [t, { label: MOVEMENT_TYPE_LABEL[t], tone: MOVEMENT_TYPE_TONE[t] }]),
);

export const MOVEMENT_TYPE_OPTIONS = Object.values(MovementType).map((t) => ({ value: t, label: MOVEMENT_TYPE_LABEL[t] }));
