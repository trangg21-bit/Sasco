import { BadRequestException } from "@nestjs/common";
import { Workbook } from "exceljs";
import { findColumn, normalizeHeader, readSheetRows, styleHeaderRow, workbookToBuffer, type ImportError } from "../../common/excel";
import { MAX_RFID_IMPORT_ROWS, rfidImportRowSchema, type RfidImportRow } from "./dto/rfid.dto";

const Headers = { Epc: "Mã RFID", Sku: "Mã SKU" } as const;

export async function parseRfidImport(buffer: Buffer) {
  const sheet = await readSheetRows(buffer);
  const headerIndex = sheet.findIndex(cells => cells.some(cell => cell !== null));
  if (headerIndex < 0) throw new BadRequestException("File Excel không có dữ liệu.");
  const header = sheet[headerIndex].map(normalizeHeader);
  const epcIndex = findColumn(header, [normalizeHeader(Headers.Epc), "epc"]);
  const skuIndex = findColumn(header, [normalizeHeader(Headers.Sku), "sku"]);
  if (epcIndex < 0 || skuIndex < 0) throw new BadRequestException("File cần có hai cột Mã RFID và Mã SKU.");

  const entries = sheet.slice(headerIndex + 1)
    .map((cells, index) => ({ cells, row: headerIndex + index + 2 }))
    .filter(({ cells }) => cells.some(cell => cell !== null));
  if (entries.length > MAX_RFID_IMPORT_ROWS) throw new BadRequestException(`File tối đa ${MAX_RFID_IMPORT_ROWS} dòng RFID.`);

  const rows: RfidImportRow[] = [];
  const errors: ImportError[] = [];
  for (const { cells, row } of entries) {
    if (typeof cells[epcIndex] === "number") {
      errors.push({ row, message: "Định dạng cột Mã RFID là Text rồi nhập lại mã để giữ đủ ký tự." });
      continue;
    }
    const parsed = rfidImportRowSchema.safeParse({ row, epc: cells[epcIndex] ?? "", skuCode: String(cells[skuIndex] ?? "") });
    if (parsed.success) rows.push(parsed.data);
    else errors.push({ row, message: parsed.error.issues[0]?.message ?? "Dòng RFID không hợp lệ." });
  }
  return { rows, errors, totalRows: entries.length };
}

export function buildRfidImportTemplate() {
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Danh sách RFID");
  sheet.columns = [
    { header: Headers.Epc, width: 32, style: { numFmt: "@" } },
    { header: Headers.Sku, width: 36, style: { numFmt: "@" } },
  ];
  styleHeaderRow(sheet);
  const guide = workbook.addWorksheet("Hướng dẫn");
  guide.columns = [{ header: "Cột", width: 20 }, { header: "Cách nhập", width: 85 }];
  guide.addRows([
    [Headers.Epc, "Một EPC trên mỗi dòng. Giữ định dạng Text để Excel giữ nguyên mã."],
    [Headers.Sku, "Nhập mã SKU đang hoạt động. Có thể gán nhiều RFID cho cùng một SKU."],
    ["Nhập kho", "RFID mới ở trạng thái Mới tạo. Dùng phiếu nhập để đưa hàng vào kho."],
  ]);
  styleHeaderRow(guide);
  return workbookToBuffer(workbook);
}
