import { AuditEntity, SoftDeleteEntity } from "../../../common/entities";

export const ReceiptStatus = { Draft: "draft", Completed: "completed", Cancelled: "cancelled" } as const;
export const ReceiptReference = { Type: "receipt" } as const;
export type ReceiptStatusValue = typeof ReceiptStatus[keyof typeof ReceiptStatus];

export const RECEIPT_STATUS_LABEL: Record<ReceiptStatusValue, string> = {
  draft: "Nháp", completed: "Hoàn tất", cancelled: "Đã hủy",
};

/** Bảng `sasco.receipts`. Ngày dùng chuỗi `yyyy-MM-dd` (không qua múi giờ). */
export class Receipt extends SoftDeleteEntity {
  discrepancyReason!: string | null;
  code!: string;
  warehouseId!: string;
  supplierName!: string;
  receiptDate!: string;
  invoiceNo!: string | null;
  note!: string;
  status!: ReceiptStatusValue;
  totalQuantity!: number;
  totalAmount!: number;
  completedAt!: Date | null;
  completedBy!: string | null;
  cancelledAt!: Date | null;
  cancelledBy!: string | null;
  cancelReason!: string | null;
}

/** Bảng `sasco.receipt_lines`. */
export class ReceiptLine extends AuditEntity {
  receivedQuantity!: number | null;
  receiptId!: string;
  lineNo!: number;
  skuId!: string;
  quantity!: number;
  unitCost!: number | null;
  lineAmount!: number | null;
  lotNo!: string | null;
  expiryDate!: string | null;
}

/** Dòng phiếu kèm mã và tên SKU (khi xem chi tiết). */
export interface ReceiptLineView extends ReceiptLine { skuCode: string; skuName: string }

/** Phiếu kèm tên kho / người dùng; `lines` chỉ có khi xem chi tiết. */
export interface ReceiptView extends Receipt {
  warehouseName: string;
  createdByName: string;
  completedByName: string | null;
  cancelledByName: string | null;
  lines?: ReceiptLineView[];
}
