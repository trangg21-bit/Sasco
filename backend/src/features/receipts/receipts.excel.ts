import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { MAX_LINES, receiptLineSchema, ReceiptLineInput } from "./dto/receipt.dto";
import { RECEIPT_STATUS_LABEL, ReceiptStatusValue } from "./entities/receipt.entity";

export interface ImportError { row: number; message: string }
export interface ImportResult { lines: ReceiptLineInput[]; errors: ImportError[]; totalRows: number }

export interface ReceiptExportRow {
  code: string; warehouseName: string; supplierName: string; receiptDate: string; invoiceNo: string | null; status: ReceiptStatusValue;
  totalQuantity: number; totalAmount: number; createdByName: string; createdAt: Date; note: string;
}

/** Tên cột chấp nhận trong file import (không phân biệt hoa thường). */
const HEADERS = {
  sku: ["mã sku", "ma sku", "sku", "sku id"],
  quantity: ["số lượng", "so luong", "quantity"],
  unitCost: ["giá nhập", "gia nhap", "unit cost"],
  lotNo: ["số lô", "so lo", "lot", "lot no"],
  expiryDate: ["hạn dùng", "han dung", "expiry", "expiry date"],
} as const;

/** Giá trị ô Excel (có thể là Date, công thức, rich text…) → chuỗi / số / Date đơn giản. */
function cellValue(v: ExcelJS.CellValue): string | number | Date | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number" || v instanceof Date) return v;
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "object") {
    if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map(t => t.text).join("").trim() || null;
    if ("text" in v) return String(v.text).trim() || null;
  }
  return null;
}

/** Đọc sheet đầu tiên của file .xlsx thành mảng dòng (chỉ số 0 = cột A). */
export async function readSheetRows(buffer: Buffer): Promise<(string | number | Date | null)[][]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new BadRequestException("Không đọc được file. Vui lòng dùng file Excel (.xlsx) theo mẫu.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException("File Excel không có dữ liệu.");
  const rows: (string | number | Date | null)[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells: (string | number | Date | null)[] = [];
    for (let c = 1; c <= row.cellCount; c++) cells.push(cellValue(row.getCell(c).value));
    rows[rowNumber - 1] = cells;
  });
  return Array.from(rows, r => r ?? []);
}

const normalize = (v: unknown) => String(v ?? "").trim().toLowerCase();

/** `Date` của Excel (UTC) hoặc chuỗi dd/MM/yyyy, yyyy-MM-dd → yyyy-MM-dd; sai thì `undefined`. */
export function parseDateCell(v: string | number | Date | null): string | null | undefined {
  if (v === null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : v.toISOString().slice(0, 10);
  const text = String(v).trim();
  let y: string, m: string, d: string;
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (vn) { [, d, m, y] = vn as unknown as string[]; } else if (iso) { [, y, m, d] = iso as unknown as string[]; } else return undefined;
  const out = `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  const check = new Date(`${out}T00:00:00Z`);
  return Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== out ? undefined : out;
}

/**
 * Kiểm tra từng dòng của file import (hàm thuần, không đụng database).
 * Dòng hợp lệ vào `lines`, dòng lỗi vào `errors` kèm số dòng Excel để người dùng sửa.
 */
export function buildImportResult(rows: (string | number | Date | null)[][], opts: { duplicates: "error" | "merge"; receiptDate?: string | undefined }): ImportResult {
  const headerIndex = rows.findIndex(r => r.some(c => c !== null));
  if (headerIndex < 0) throw new BadRequestException("File Excel không có dữ liệu.");
  const header = rows[headerIndex]!.map(normalize);
  const col = (names: readonly string[]) => header.findIndex(h => names.includes(h));
  const idx = { sku: col(HEADERS.sku), quantity: col(HEADERS.quantity), unitCost: col(HEADERS.unitCost), lotNo: col(HEADERS.lotNo), expiryDate: col(HEADERS.expiryDate) };
  if (idx.sku < 0 || idx.quantity < 0) throw new BadRequestException("File thiếu cột bắt buộc: Mã SKU, Số lượng. Vui lòng dùng file mẫu.");

  const data = rows.slice(headerIndex + 1).map((cells, i) => ({ cells, row: headerIndex + i + 2 })).filter(r => r.cells.some(c => c !== null));
  if (data.length > MAX_LINES) throw new BadRequestException(`File tối đa ${MAX_LINES} dòng dữ liệu.`);

  const lines: ReceiptLineInput[] = [];
  const errors: ImportError[] = [];
  const seen = new Map<string, number>(); // skuId → vị trí trong `lines`
  const seenRow = new Map<string, number>();
  const fail = (row: number, message: string) => errors.push({ row, message });
  const pick = (cells: (string | number | Date | null)[], i: number) => (i < 0 ? null : (cells[i] ?? null));

  for (const { cells, row } of data) {
    const sku = String(pick(cells, idx.sku) ?? "").trim();
    const rawQty = pick(cells, idx.quantity);
    const rawCost = pick(cells, idx.unitCost);
    const expiry = parseDateCell(pick(cells, idx.expiryDate));
    if (!sku) { fail(row, "Thiếu Mã SKU"); continue; }
    const quantity = typeof rawQty === "number" ? rawQty : Number(String(rawQty ?? "").replace(/\s/g, ""));
    if (rawQty === null || !Number.isFinite(quantity)) { fail(row, "Số lượng không hợp lệ"); continue; }
    const unitCost = rawCost === null ? null : typeof rawCost === "number" ? rawCost : Number(String(rawCost).replace(/\s/g, ""));
    if (unitCost !== null && !Number.isFinite(unitCost)) { fail(row, "Giá nhập không hợp lệ"); continue; }
    if (expiry === undefined) { fail(row, "Hạn dùng không hợp lệ (dd/MM/yyyy)"); continue; }

    const parsed = receiptLineSchema.safeParse({ skuId: sku, quantity, unitCost, lotNo: pick(cells, idx.lotNo) === null ? null : String(pick(cells, idx.lotNo)), expiryDate: expiry });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      fail(row, issue?.path[0] === "skuId" ? "Mã SKU không hợp lệ (cần ID dạng UUID)" : (issue?.message ?? "Dòng không hợp lệ"));
      continue;
    }
    const line = parsed.data;
    if (opts.receiptDate && line.expiryDate && line.expiryDate <= opts.receiptDate) { fail(row, "Hạn dùng phải sau ngày chứng từ"); continue; }

    const at = seen.get(line.skuId);
    if (at !== undefined) {
      if (opts.duplicates === "error") { fail(row, `Trùng SKU với dòng ${seenRow.get(line.skuId)}`); continue; }
      lines[at]!.quantity += line.quantity;
      continue;
    }
    seen.set(line.skuId, lines.length);
    seenRow.set(line.skuId, row);
    lines.push(line);
  }
  return { lines, errors, totalRows: data.length };
}

const toBuffer = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer());
const styleHeader = (sheet: ExcelJS.Worksheet) => {
  const head = sheet.getRow(1);
  head.font = { bold: true };
  head.alignment = { vertical: "middle" };
  head.eachCell(c => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3FA" } }; });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
};

/** File mẫu để người dùng điền rồi import. */
export async function buildImportTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Danh sách sản phẩm");
  sheet.columns = [
    { header: "Mã SKU", key: "sku", width: 40 }, { header: "Số lượng", key: "quantity", width: 12 },
    { header: "Giá nhập", key: "unitCost", width: 14 }, { header: "Số lô", key: "lotNo", width: 14 }, { header: "Hạn dùng", key: "expiryDate", width: 14 },
  ];
  sheet.addRow({ sku: "00000000-0000-4000-8000-000000000000", quantity: 10, unitCost: 125000, lotNo: "LOT-01", expiryDate: "31/12/2027" });
  styleHeader(sheet);
  return toBuffer(wb);
}

/** Danh sách phiếu nhập → file Excel. */
export async function buildReceiptExport(rows: ReceiptExportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Phiếu nhập");
  sheet.columns = [
    { header: "Mã phiếu", key: "code", width: 16 }, { header: "Kho nhận", key: "warehouseName", width: 26 },
    { header: "Nhà cung cấp", key: "supplierName", width: 28 }, { header: "Ngày chứng từ", key: "receiptDate", width: 14, style: { numFmt: "dd/mm/yyyy" } },
    { header: "Số hóa đơn", key: "invoiceNo", width: 16 }, { header: "Trạng thái", key: "status", width: 12 },
    { header: "Tổng số lượng", key: "totalQuantity", width: 14, style: { numFmt: "#,##0" } }, { header: "Tổng tiền (VND)", key: "totalAmount", width: 18, style: { numFmt: "#,##0" } },
    { header: "Người tạo", key: "createdByName", width: 22 }, { header: "Ngày tạo", key: "createdAt", width: 18, style: { numFmt: "dd/mm/yyyy hh:mm" } },
    { header: "Ghi chú", key: "note", width: 36 },
  ];
  for (const r of rows) {
    sheet.addRow({ ...r, receiptDate: new Date(`${r.receiptDate}T00:00:00Z`), invoiceNo: r.invoiceNo ?? "", status: RECEIPT_STATUS_LABEL[r.status] });
  }
  styleHeader(sheet);
  return toBuffer(wb);
}
