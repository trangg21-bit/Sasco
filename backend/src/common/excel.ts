import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";

/** Giá trị một ô Excel sau khi đơn giản hóa (chuỗi, số, ngày hoặc trống). */
export type ExcelCell = string | number | Date | null;

/** Lỗi của một dòng trong file import; `row` là số dòng Excel (tính cả dòng tiêu đề). */
export interface ImportError { row: number; message: string }

export const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Giá trị ô Excel (có thể là Date, công thức, rich text…) → chuỗi / số / Date đơn giản. */
function cellValue(v: ExcelJS.CellValue): ExcelCell {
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
export async function readSheetRows(buffer: Buffer): Promise<ExcelCell[][]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new BadRequestException("Không đọc được file. Vui lòng dùng file Excel (.xlsx) theo mẫu.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException("File Excel không có dữ liệu.");
  const rows: ExcelCell[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells: ExcelCell[] = [];
    for (let c = 1; c <= row.cellCount; c++) cells.push(cellValue(row.getCell(c).value));
    rows[rowNumber - 1] = cells;
  });
  return Array.from(rows, r => r ?? []);
}

/** Tiêu đề cột để so khớp: bỏ khoảng trắng thừa, viết thường. */
export const normalizeHeader = (v: unknown) => String(v ?? "").trim().toLowerCase();

/** Vị trí cột đầu tiên có tiêu đề nằm trong `names`; -1 nếu không có. */
export const findColumn = (header: string[], names: readonly string[]) => header.findIndex(h => names.includes(h));

export const workbookToBuffer = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer());

/** Tô đậm hàng tiêu đề, nền nhạt và cố định hàng này khi cuộn. */
export function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const head = sheet.getRow(1);
  head.font = { bold: true };
  head.alignment = { vertical: "middle" };
  head.eachCell(c => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3FA" } }; });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}
