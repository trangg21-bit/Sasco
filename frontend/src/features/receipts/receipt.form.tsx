import type { ReactNode } from "react";
import { toISODate, type FormConfig, type FormValues, type Option } from "@/components/common";
import {
  INVOICE_MAX_LENGTH, LOT_MAX_LENGTH, MAX_RECEIPT_LINES, MAX_RECEIPT_QUANTITY, MAX_RECEIPT_UNIT_COST, NOTE_MAX_LENGTH, ReceiptField, ReceiptLineField, SUPPLIER_MAX_LENGTH,
} from "@/constants/receipt.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import { fmtNum, fmtVnd } from "@/lib/format";
import type { ImportedLine, Receipt, ReceiptInput, ReceiptLineInput } from "@/types/receipt.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";

const loadSkus = skuOptionsLoader(SkuOptionsRoute.Receipts);

const sum = (rows: FormValues[], pick: (row: FormValues) => number) => rows.reduce((total, row) => total + pick(row), 0);
const lineAmount = (row: FormValues) => Number(row[ReceiptLineField.Quantity]) * Number(row[ReceiptLineField.UnitCost]);
const hasAmount = (row: FormValues) => Number(row[ReceiptLineField.Quantity]) > 0 && row[ReceiptLineField.UnitCost] !== null;

/** Mỗi SKU một dòng; hạn dùng phải sau ngày chứng từ. */
function checkLines(value: unknown, all: FormValues): string | null {
  const rows = value as FormValues[];
  const skus = rows.map((r) => String(r[ReceiptLineField.SkuId]).toLowerCase());
  if (new Set(skus).size !== skus.length) return "Mỗi SKU chỉ xuất hiện một dòng trong phiếu";
  const receiptDate = String(all[ReceiptField.ReceiptDate]);
  if (rows.some((r) => r[ReceiptLineField.ExpiryDate] !== "" && String(r[ReceiptLineField.ExpiryDate]) <= receiptDate)) return "Hạn dùng phải sau ngày chứng từ";
  return null;
}

/** Dòng của form (ô trống là chuỗi rỗng / null) từ dòng sản phẩm của API hoặc file import. */
export function toFormLine(line: Pick<ReceiptLineInput, "skuId" | "quantity" | "unitCost" | "lotNo" | "expiryDate">): FormValues {
  return {
    [ReceiptLineField.SkuId]: line.skuId,
    [ReceiptLineField.Quantity]: line.quantity,
    [ReceiptLineField.UnitCost]: line.unitCost,
    [ReceiptLineField.LotNo]: line.lotNo ?? "",
    [ReceiptLineField.ExpiryDate]: line.expiryDate ?? "",
  };
}

/** Cộng dòng import vào danh sách đang nhập: trùng SKU thì cộng dồn số lượng. */
export function mergeImportedLines(rows: FormValues[], imported: ImportedLine[]): FormValues[] {
  const merged = rows.map((r) => ({ ...r }));
  for (const line of imported) {
    const existing = merged.find((r) => String(r[ReceiptLineField.SkuId]).toLowerCase() === line.skuId.toLowerCase());
    if (existing) existing[ReceiptLineField.Quantity] = Number(existing[ReceiptLineField.Quantity]) + line.quantity;
    else merged.push(toFormLine(line));
  }
  return merged;
}

/** Cấu hình form tạo mới (`receipt` là null) hoặc sửa phiếu nhập, dùng với FormDialog. */
export function receiptFormConfig(o: {
  receipt: Receipt | null;
  warehouses: AssignedWarehouse[];
  defaultWarehouseId?: string;
  /** Nhãn (mã · tên) của các SKU đã có trên form, để ô chọn SKU hiện tên thay vì ID */
  skuLabels: Option[];
  /** Nút bổ sung cạnh "Thêm dòng" (Import Excel) */
  linesToolbar: (ctx: { rows: FormValues[]; setRows: (rows: FormValues[]) => void }) => ReactNode;
}): FormConfig {
  const { receipt, warehouses } = o;
  const isReceivingWarehouse = (id: unknown) => warehouses.some((w) => w.id === id);
  return {
    title: "Tạo phiếu nhập kho",
    editTitle: "Chỉnh sửa phiếu nhập",
    description: receipt
      ? "Lưu thay đổi sẽ xóa danh sách EPC đã quét. Cần quét lại để nhận hàng."
      : "Ghi nhận hàng nhập kho. Phiếu chỉ cộng tồn kho khi được hoàn tất.",
    isEdit: receipt !== null,
    defaultColumns: 6,
    ...(receipt ? {
      data: {
        [ReceiptField.Warehouse]: isReceivingWarehouse(receipt.warehouseId) ? receipt.warehouseId : "",
        [ReceiptField.Supplier]: receipt.supplierName,
        [ReceiptField.ReceiptDate]: receipt.receiptDate,
        [ReceiptField.InvoiceNo]: receipt.invoiceNo ?? "",
        [ReceiptField.Note]: receipt.note,
        [ReceiptField.Lines]: receipt.lines!.map(toFormLine),
      },
    } : {}),
    fields: [
      { key: ReceiptField.Warehouse, type: "select", label: "Kho nhận", required: true, placeholder: "Chọn kho",
        ...(isReceivingWarehouse(o.defaultWarehouseId) ? { defaultValue: o.defaultWarehouseId } : {}),
        options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })),
        validation: { errorMessage: "Chọn kho nhận", custom: isReceivingWarehouse } },
      { key: ReceiptField.Supplier, type: "text", label: "Nhà cung cấp", required: true, placeholder: "Tên nhà cung cấp",
        validation: { maxLength: SUPPLIER_MAX_LENGTH, errorMessage: "Nhập nhà cung cấp" } },
      { key: ReceiptField.ReceiptDate, type: "date", label: "Ngày chứng từ", required: true, placeholder: "Chọn ngày chứng từ", defaultValue: toISODate(new Date()) },
      { key: ReceiptField.InvoiceNo, type: "text", label: "Số hóa đơn / tờ khai", placeholder: "VD: HD-00123", validation: { maxLength: INVOICE_MAX_LENGTH } },
      { key: ReceiptField.Note, type: "textarea", label: "Ghi chú", placeholder: "Nhập ghi chú (nếu có)", rows: 2, layout: { columns: 12 }, validation: { maxLength: NOTE_MAX_LENGTH } },
      { key: ReceiptField.Lines, type: "array", label: "Chi tiết sản phẩm", required: true, validation: { custom: checkLines, errorMessage: "Thêm ít nhất một dòng sản phẩm" },
        arrayConfig: {
          variant: "table", maxItems: MAX_RECEIPT_LINES, addLabel: "Thêm dòng", toolbar: o.linesToolbar,
          defaultItem: {
            [ReceiptLineField.SkuId]: "", [ReceiptLineField.Quantity]: null, [ReceiptLineField.UnitCost]: null,
            [ReceiptLineField.LotNo]: "", [ReceiptLineField.ExpiryDate]: "",
          },
          totals: {
            [ReceiptLineField.Quantity]: (rows) => fmtNum(sum(rows, (r) => Number(r[ReceiptLineField.Quantity]))),
            [ReceiptLineField.Amount]: (rows) => fmtVnd(sum(rows, (r) => (hasAmount(r) ? lineAmount(r) : 0))),
          },
          fields: [
            { key: ReceiptLineField.SkuId, type: "select", label: "SKU", required: true, placeholder: "Tìm theo mã hoặc tên SKU", width: "20rem",
              options: o.skuLabels, loadOptions: loadSkus, validation: { errorMessage: "Chọn SKU" } },
            { key: ReceiptLineField.Quantity, type: "number", label: "Số lượng", required: true, width: "8rem", maxWidth: "12rem", align: "right",
              validation: { min: 1, max: MAX_RECEIPT_QUANTITY, errorMessage: "Số lượng lớn hơn 0" } },
            { key: ReceiptLineField.UnitCost, type: "money", label: "Giá nhập", width: "10rem", maxWidth: "16rem", align: "right", validation: { min: 0, max: MAX_RECEIPT_UNIT_COST } },
            { key: ReceiptLineField.LotNo, type: "text", label: "Số lô", width: "9rem", maxWidth: "16rem", validation: { maxLength: LOT_MAX_LENGTH } },
            { key: ReceiptLineField.ExpiryDate, type: "date", label: "Hạn dùng", width: "10rem" },
            { key: ReceiptLineField.Amount, type: "template", label: "Thành tiền", width: "9rem", align: "right",
              render: ({ values }) => <span className="num">{hasAmount(values) ? fmtVnd(lineAmount(values)) : "—"}</span> },
          ],
        } },
    ],
  };
}

const blankToNull = (v: unknown): string | null => (v === "" ? null : String(v));

/** Giá trị form (đã kiểm tra hợp lệ) → thân yêu cầu API. */
export function toReceiptInput(v: FormValues): ReceiptInput {
  return {
    warehouseId: String(v[ReceiptField.Warehouse]),
    supplierName: String(v[ReceiptField.Supplier]),
    receiptDate: String(v[ReceiptField.ReceiptDate]),
    invoiceNo: blankToNull(v[ReceiptField.InvoiceNo]),
    note: String(v[ReceiptField.Note]),
    lines: (v[ReceiptField.Lines] as FormValues[]).map((l) => ({
      skuId: String(l[ReceiptLineField.SkuId]),
      quantity: Number(l[ReceiptLineField.Quantity]),
      unitCost: l[ReceiptLineField.UnitCost] === null ? null : Number(l[ReceiptLineField.UnitCost]),
      lotNo: blankToNull(l[ReceiptLineField.LotNo]),
      expiryDate: blankToNull(l[ReceiptLineField.ExpiryDate]),
    })),
  };
}
