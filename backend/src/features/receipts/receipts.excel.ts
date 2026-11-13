import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { ExcelCell, findColumn, ImportError, normalizeHeader, styleHeaderRow, workbookToBuffer } from "../../common/excel";
import { MAX_LINES, receiptLineSchema, ReceiptLineInput } from "./dto/receipt.dto";
import { RECEIPT_STATUS_LABEL, ReceiptStatusValue } from "./entities/receipt.entity";

/** Dòng import đã tra được SKU: kèm mã và tên SKU để hiển thị trên form. */
export type { ImportError };
export interface ImportedLine extends ReceiptLineInput { skuCode: string; skuName: string }
export interface ImportResult { lines: ImportedLine[]; errors: ImportError[]; totalRows: number }

/** Dòng Excel đã kiểm tra số lượng / giá / lô / hạn dùng; `sku` là mã hoặc ID người dùng nhập, chưa tra database. */
export interface ParsedImportRow { row: number; sku: string; quantity: number; unitCost: number | null; lotNo: string | null; expiryDate: string | null }
export interface ParsedImport { parsed: ParsedImportRow[]; errors: ImportError[]; totalRows: number }

/** SKU tra được từ database (khóa là mã hoặc ID viết thường). */
export interface SkuRef { id: string; code: string; name: string }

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

/** Giữ chỗ để dùng lại `receiptLineSchema` khi kiểm tra dòng import (SKU thật được tra sau). */
const PLACEHOLDER_SKU_ID = "00000000-0000-4000-8000-000000000000";

/** `Date` của Excel (UTC) hoặc chuỗi dd/MM/yyyy, yyyy-MM-dd → yyyy-MM-dd; sai thì `undefined`. */
export function parseDateCell(v: ExcelCell): string | null | undefined {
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
 * Kiểm tra từng dòng của file import (hàm thuần, không đụng database): số lượng, giá nhập, số lô, hạn dùng.
 * Mã SKU chỉ được lấy ra; việc tra SKU và phát hiện trùng làm ở `resolveImportRows`.
 */
export function parseImportRows(rows: ExcelCell[][]): ParsedImport {
  const headerIndex = rows.findIndex(r => r.some(c => c !== null));
  if (headerIndex < 0) throw new BadRequestException("File Excel không có dữ liệu.");
  const header = rows[headerIndex]!.map(normalizeHeader);
  const col = (names: readonly string[]) => findColumn(header, names);
  const idx = { sku: col(HEADERS.sku), quantity: col(HEADERS.quantity), unitCost: col(HEADERS.unitCost), lotNo: col(HEADERS.lotNo), expiryDate: col(HEADERS.expiryDate) };
  if (idx.sku < 0 || idx.quantity < 0) throw new BadRequestException("File thiếu cột bắt buộc: Mã SKU, Số lượng. Vui lòng dùng file mẫu.");

  const data = rows.slice(headerIndex + 1).map((cells, i) => ({ cells, row: headerIndex + i + 2 })).filter(r => r.cells.some(c => c !== null));
  if (data.length > MAX_LINES) throw new BadRequestException(`File tối đa ${MAX_LINES} dòng dữ liệu.`);

  const parsed: ParsedImportRow[] = [];
  const errors: ImportError[] = [];
  const fail = (row: number, message: string) => errors.push({ row, message });
  const pick = (cells: ExcelCell[], i: number) => (i < 0 ? null : (cells[i] ?? null));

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

    // Dùng lại schema của dòng phiếu; skuId chỉ là chỗ giữ chỗ vì SKU được tra riêng.
    const checked = receiptLineSchema.safeParse({ skuId: PLACEHOLDER_SKU_ID, quantity, unitCost, lotNo: pick(cells, idx.lotNo) === null ? null : String(pick(cells, idx.lotNo)), expiryDate: expiry });
    if (!checked.success) { fail(row, checked.error.issues[0]?.message ?? "Dòng không hợp lệ"); continue; }
    parsed.push({ row, sku, quantity: checked.data.quantity, unitCost: checked.data.unitCost, lotNo: checked.data.lotNo, expiryDate: checked.data.expiryDate });
  }
  return { parsed, errors, totalRows: data.length };
}

/** Tra mã SKU của các dòng đã đọc, báo SKU không tồn tại và xử lý SKU trùng (báo lỗi hoặc cộng dồn). */
export function resolveImportRows(input: ParsedImport, lookup: Map<string, SkuRef>, opts: { duplicates: "error" | "merge"; receiptDate?: string | undefined }): ImportResult {
  const lines: ImportedLine[] = [];
  const errors = [...input.errors];
  const firstRow = new Map<string, number>();
  for (const p of input.parsed) {
    const sku = lookup.get(p.sku.toLowerCase());
    if (!sku) { errors.push({ row: p.row, message: `Không tìm thấy SKU "${p.sku}" (hoặc SKU đã ngưng dùng)` }); continue; }
    if (opts.receiptDate && p.expiryDate && p.expiryDate <= opts.receiptDate) { errors.push({ row: p.row, message: "Hạn dùng phải sau ngày chứng từ" }); continue; }
    const existing = lines.find(l => l.skuId === sku.id);
    if (existing) {
      if (opts.duplicates === "error") { errors.push({ row: p.row, message: `Trùng SKU với dòng ${firstRow.get(sku.id)}` }); continue; }
      existing.quantity += p.quantity;
      continue;
    }
    firstRow.set(sku.id, p.row);
    lines.push({ skuId: sku.id, skuCode: sku.code, skuName: sku.name, quantity: p.quantity, unitCost: p.unitCost, lotNo: p.lotNo, expiryDate: p.expiryDate });
  }
  return { lines, errors: errors.sort((x, y) => x.row - y.row), totalRows: input.totalRows };
}

/** File mẫu để người dùng điền rồi import. */
export async function buildImportTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Danh sách sản phẩm");
  sheet.columns = [
    { header: "Mã SKU", key: "sku", width: 40 }, { header: "Số lượng", key: "quantity", width: 12 },
    { header: "Giá nhập", key: "unitCost", width: 14 }, { header: "Số lô", key: "lotNo", width: 14 }, { header: "Hạn dùng", key: "expiryDate", width: 14 },
  ];
  sheet.addRow({ sku: "SKU-0001", quantity: 10, unitCost: 125000, lotNo: "LOT-01", expiryDate: "31/12/2027" });
  styleHeaderRow(sheet);
  return workbookToBuffer(wb);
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
  styleHeaderRow(sheet);
  return workbookToBuffer(wb);
}
