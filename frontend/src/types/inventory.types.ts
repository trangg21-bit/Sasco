export enum MovementType {
  Receipt = "receipt",
  Issue = "issue",
  Transfer = "transfer",
  Adjust = "adjust",
}

/** Khớp `InventoryBalanceView` của backend: tồn hiện tại của một SKU tại một kho. */
export interface InventoryBalance {
  warehouseId: string;
  warehouseName: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  quantity: number;
  lastMovementAt: string | null;
  updatedAt: string;
}

/** Khớp `InventoryMovementView` của backend: một dòng lịch sử biến động tồn (chỉ thêm, không sửa). */
export interface InventoryMovement {
  id: string;
  warehouseId: string;
  warehouseName: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  type: MovementType;
  quantityChange: number;
  quantityAfter: number;
  refType: string;
  refId: string;
  /** Mã chứng từ gây ra biến động (vd. mã phiếu nhập) */
  refCode: string | null;
  note: string | null;
  createdByName: string;
  createdAt: string;
}
