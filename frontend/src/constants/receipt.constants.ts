import type { Tone } from "@/components/app/StatusBadge";
import { ReceiptStatus } from "@/types/receipt.types";

export const RECEIPT_REALTIME_INTERVAL_MS = 1000;

/** Route API phiếu nhập. Route theo id: `receiptPath(id, action?)`. */
export enum ReceiptApi {
  Base = "/receipts",
  Export = "/receipts/export",
  ImportTemplate = "/receipts/import-template",
  ImportLines = "/receipts/import-lines",
  Barcode = "/receipts/barcode",
}

/** Thao tác trạng thái trên một phiếu (`/receipts/:id/<action>`). */
export enum ReceiptAction {
  Reads = "reads",
  Complete = "complete",
  Cancel = "cancel",
  /** Hủy phiếu đã hoàn tất: đảo tồn kho và RFID. */
  Reverse = "reverse",
}

export const receiptPath = (id: string, action?: ReceiptAction) => `${ReceiptApi.Base}/${id}${action ? `/${action}` : ""}`;

export enum ReceiptQueryKey {
  Reads = "receipt-reads",
  Detail = "receipt-detail",
}

export enum ReceiptFile {
  Export = "danh-sach-phieu-nhap.xlsx",
  ImportTemplate = "mau-import-san-pham.xlsx",
}

/** Khóa ô lọc của danh sách. `ReceiptDate` là khoảng ngày nên FilterBar lưu ở `min…` / `max…`. */
export enum ReceiptFilterKey {
  Query = "q",
  Status = "status",
  Warehouse = "warehouseId",
  ReceiptDate = "receiptDate",
  ReceiptDateFrom = "minReceiptDate",
  ReceiptDateTo = "maxReceiptDate",
}

/** Khóa field của form phiếu nhập (cấp phiếu). */
export enum ReceiptField {
  Warehouse = "warehouseId",
  Supplier = "supplierName",
  ReceiptDate = "receiptDate",
  InvoiceNo = "invoiceNo",
  Note = "note",
  Lines = "lines",
}

/** Khóa field của một dòng sản phẩm trong form. `Amount` chỉ để hiển thị (số lượng × giá nhập). */
export enum ReceiptLineField {
  SkuId = "skuId",
  Quantity = "quantity",
  UnitCost = "unitCost",
  LotNo = "lotNo",
  ExpiryDate = "expiryDate",
  Amount = "amount",
}

/** Nút lưu ở chân form tạo / sửa phiếu. */
export enum ReceiptFormAction {
  SaveDraft = "save-draft",
  SaveAndComplete = "save-and-complete",
}

export const RECEIPT_STATUS_LABEL: Record<ReceiptStatus, string> = {
  [ReceiptStatus.Draft]: "Nháp",
  [ReceiptStatus.Completed]: "Hoàn tất",
  [ReceiptStatus.Cancelled]: "Đã hủy",
};

export const RECEIPT_STATUS_TONE: Record<ReceiptStatus, Tone> = {
  [ReceiptStatus.Draft]: "neutral",
  [ReceiptStatus.Completed]: "success",
  [ReceiptStatus.Cancelled]: "danger",
};

/** Dùng cho cột trạng thái của CommonTable / ViewDialog. */
export const RECEIPT_STATUS_MAP = Object.fromEntries(
  Object.values(ReceiptStatus).map((s) => [s, { label: RECEIPT_STATUS_LABEL[s], tone: RECEIPT_STATUS_TONE[s] }]),
);

export const RECEIPT_STATUS_OPTIONS = Object.values(ReceiptStatus).map((s) => ({ value: s, label: RECEIPT_STATUS_LABEL[s] }));

/** Giới hạn khớp backend. */
export const MAX_RECEIPT_LINES = 1000;
export const MAX_RECEIPT_QUANTITY = 1_000_000;
/** Giá nhập tối đa mỗi đơn vị (đồng), khớp giới hạn của API. */
export const MAX_RECEIPT_UNIT_COST = 1_000_000_000_000;
export const SUPPLIER_MAX_LENGTH = 150;
export const INVOICE_MAX_LENGTH = 50;
export const LOT_MAX_LENGTH = 50;
export const NOTE_MAX_LENGTH = 500;
