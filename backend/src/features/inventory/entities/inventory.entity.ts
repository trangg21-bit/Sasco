import { CompositeKeyAuditEntity, AuditEntity } from "../../../common/entities";

export const MovementType = { Receipt: "receipt", Issue: "issue", Transfer: "transfer", Adjust: "adjust" } as const;
export type MovementTypeValue = typeof MovementType[keyof typeof MovementType];

/** Bảng `sasco.inventory_balances` (khóa ghép kho + SKU). */
export class InventoryBalance extends CompositeKeyAuditEntity {
  warehouseId!: string;
  skuId!: string;
  quantity!: number;
  lastMovementAt!: Date | null;
}

/** Bảng `sasco.inventory_movements`: chỉ thêm, không sửa/xóa. Tồn = tổng `quantityChange` theo (kho, SKU). */
export class InventoryMovement extends AuditEntity {
  warehouseId!: string;
  skuId!: string;
  type!: MovementTypeValue;
  quantityChange!: number;
  quantityAfter!: number;
  /** Loại chứng từ gây ra biến động, vd `receipt` */
  refType!: string;
  refId!: string;
  note!: string | null;
}

export interface InventoryBalanceView extends InventoryBalance { warehouseName: string; skuCode: string; skuName: string }
export interface InventoryMovementView extends InventoryMovement {
  warehouseName: string;
  skuCode: string;
  skuName: string;
  /** Mã chứng từ (vd mã phiếu nhập) nếu tra được */
  refCode: string | null;
  createdByName: string;
}
