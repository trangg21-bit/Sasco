import type { ImportError } from "./import.types";

export enum ReceiptStatus {
  Draft = "draft",
  Completed = "completed",
  Cancelled = "cancelled",
}

/** Cách xử lý khi file import có SKU trùng. */
export enum DuplicateMode {
  Error = "error",
  Merge = "merge",
}

/** Khớp `ReceiptLine` của backend. */
export interface ReceiptLine {
  receivedQuantity?: number | null;
  id: string;
  receiptId: string;
  lineNo: number;
  skuId: string;
  skuCode: string;
  skuName: string;
  quantity: number;
  unitCost: number | null;
  lineAmount: number | null;
  lotNo: string | null;
  expiryDate: string | null;
}

/** Khớp `ReceiptView` của backend; `lines` chỉ có ở chi tiết. Ngày là chuỗi `yyyy-MM-dd`. */
export interface Receipt {
  discrepancyReason?: string | null;
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  supplierName: string;
  receiptDate: string;
  invoiceNo: string | null;
  note: string;
  status: ReceiptStatus;
  totalQuantity: number;
  totalAmount: number;
  completedAt: string | null;
  completedByName: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  lines?: ReceiptLine[];
}

export interface ReceiptTagRead { tagId: string; lineId: string; epc: string; skuCode: string; skuName: string; scannedAt: string }

export interface ReceiptLineInput {
  skuId: string;
  quantity: number;
  unitCost: number | null;
  lotNo: string | null;
  expiryDate: string | null;
}

export interface ReceiptInput {
  warehouseId: string;
  supplierName: string;
  receiptDate: string;
  invoiceNo: string | null;
  note: string;
  lines: ReceiptLineInput[];
}

/** Dòng import đã tra được SKU: kèm mã và tên SKU để hiển thị trên form. */
export interface ImportedLine extends ReceiptLineInput {
  skuCode: string;
  skuName: string;
}

export interface ImportResult {
  lines: ImportedLine[];
  errors: ImportError[];
  totalRows: number;
}
