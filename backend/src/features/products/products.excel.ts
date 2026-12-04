import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { ExcelCell, findColumn, ImportError, normalizeHeader, styleHeaderRow, workbookToBuffer } from "../../common/excel";
import type { ProductAttribute } from "../skus/entities/sku.entity";
import { ImportDuplicate, MAX_IMPORT_ROWS, ImportProductInput, importProductSchema } from "./dto/product.dto";
import { ProductStatus } from "./entities/product.entity";

export const ATTRIBUTE_SEPARATOR = ";";
export const ATTRIBUTE_NAME_SEPARATOR = ":";
export const ATTRIBUTE_VALUE_SEPARATOR = "|";

/** Tên cột chấp nhận trong file import (không phân biệt hoa thường). */
const HEADERS = {
  code: ["mã sản phẩm", "ma san pham", "code"],
  name: ["tên sản phẩm", "ten san pham", "name"],
  type: ["mã loại", "ma loai", "loại hàng hóa"],
  group: ["mã nhóm", "ma nhom", "nhóm hàng hóa"],
  unit: ["mã đơn vị tính", "ma don vi tinh", "mã đơn vị", "đơn vị tính"],
  description: ["mô tả", "mo ta", "description"],
  attributes: ["đặc tính", "dac tinh", "attributes"],
  salePrice: ["giá bán (vnd)", "giá bán", "gia ban", "price"],
  imageUrl: ["url ảnh", "url anh", "image url", "ảnh"],
} as const;

/** Giữ chỗ để dùng lại `productSchema` khi kiểm tra dòng import (nhóm / đơn vị thật được tra sau). */
const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000000";

/** Dòng Excel đã kiểm tra định dạng; mã loại / nhóm / đơn vị tính còn là mã người dùng nhập, chưa tra database. */
export interface ParsedProductRow { row: number; typeCode: string; groupCode: string; unitCode: string; product: ImportProductInput }
export interface ParsedProducts { parsed: ParsedProductRow[]; errors: ImportError[]; totalRows: number }

/** Sản phẩm trong kết quả import: dữ liệu để ghi + tên danh mục để hiển thị. */
export interface ImportedProduct extends ImportProductInput { row: number; productGroupName: string; unitName: string }
export interface ProductImportResult { rows: ImportedProduct[]; errors: ImportError[]; skipped: number; totalRows: number }

/** Danh mục tra được từ database; khóa là mã viết thường. */
export interface CodeLookup<T> { byCode: Map<string, T> }
export interface GroupRef { id: string; name: string; productTypeId: string }
export interface TypeRef { id: string }
export interface UnitRef { id: string; name: string }

/** "Size: S|M|L; Màu: Đỏ|Xanh" → danh sách đặc tính. Ném lỗi (có thông báo) nếu sai định dạng. */
export function parseAttributesText(text: string | null): ProductAttribute[] {
  if (!text) return [];
  return text.split(ATTRIBUTE_SEPARATOR).map(part => part.trim()).filter(Boolean).map(part => {
    const at = part.indexOf(ATTRIBUTE_NAME_SEPARATOR);
    if (at <= 0) throw new Error(`Đặc tính "${part}" sai định dạng (cần "Tên: giá trị1|giá trị2")`);
    return { name: part.slice(0, at).trim(), values: part.slice(at + 1).split(ATTRIBUTE_VALUE_SEPARATOR).map(v => v.trim()).filter(Boolean) };
  });
}

const attributesToText = (attributes: ProductAttribute[]) =>
  attributes.map(a => `${a.name}${ATTRIBUTE_NAME_SEPARATOR} ${a.values.join(ATTRIBUTE_VALUE_SEPARATOR)}`).join(`${ATTRIBUTE_SEPARATOR} `);

/** Kiểm tra từng dòng của file import (hàm thuần, không đụng database). */
export function parseProductRows(rows: ExcelCell[][]): ParsedProducts {
  const headerIndex = rows.findIndex(r => r.some(c => c !== null));
  if (headerIndex < 0) throw new BadRequestException("File Excel không có dữ liệu.");
  const header = rows[headerIndex]!.map(normalizeHeader);
  const idx = Object.fromEntries(Object.entries(HEADERS).map(([k, names]) => [k, findColumn(header, names)])) as Record<keyof typeof HEADERS, number>;
  const missing = (["code", "name", "type", "group", "unit"] as const).filter(k => idx[k] < 0);
  if (missing.length) throw new BadRequestException("File thiếu cột bắt buộc: Mã sản phẩm, Tên sản phẩm, Mã loại, Mã nhóm, Mã đơn vị tính. Vui lòng dùng file mẫu.");

  const data = rows.slice(headerIndex + 1).map((cells, i) => ({ cells, row: headerIndex + i + 2 })).filter(r => r.cells.some(c => c !== null));
  if (data.length > MAX_IMPORT_ROWS) throw new BadRequestException(`File tối đa ${MAX_IMPORT_ROWS} dòng dữ liệu.`);

  const parsed: ParsedProductRow[] = [];
  const errors: ImportError[] = [];
  const text = (cells: ExcelCell[], key: keyof typeof HEADERS) => (idx[key] < 0 ? "" : String(cells[idx[key]] ?? "").trim());

  for (const { cells, row } of data) {
    const [typeCode, groupCode, unitCode] = [text(cells, "type"), text(cells, "group"), text(cells, "unit")];
    if (!typeCode) { errors.push({ row, message: "Thiếu Mã loại" }); continue; }
    if (!groupCode) { errors.push({ row, message: "Thiếu Mã nhóm" }); continue; }
    if (!unitCode) { errors.push({ row, message: "Thiếu Mã đơn vị tính" }); continue; }

    let attributes: ProductAttribute[];
    try { attributes = parseAttributesText(text(cells, "attributes") || null); } catch (e) { errors.push({ row, message: (e as Error).message }); continue; }

    const price = text(cells, "salePrice");
    if (price && !/^\d+$/.test(price)) {
      errors.push({ row, message: "Giá bán phải là số nguyên dương (VND)." });
      continue;
    }

    const checked = importProductSchema.safeParse({
      code: text(cells, "code"), name: text(cells, "name"), productGroupId: PLACEHOLDER_ID, unitId: PLACEHOLDER_ID,
      description: text(cells, "description"), attributes, generateSkus: true,
      salePrice: price ? Number(price) : undefined, imageUrl: text(cells, "imageUrl") || undefined,
    });
    if (!checked.success) { errors.push({ row, message: checked.error.issues[0]?.message ?? "Dòng không hợp lệ" }); continue; }
    parsed.push({ row, typeCode, groupCode, unitCode, product: checked.data });
  }
  return { parsed, errors, totalRows: data.length };
}

/** Tra mã loại / nhóm / đơn vị tính, kiểm tra nhóm thuộc đúng loại và xử lý mã sản phẩm trùng (trong file hoặc đã có trong hệ thống). */
export function resolveProductRows(
  input: ParsedProducts,
  lookups: { types: Map<string, TypeRef>; groups: Map<string, GroupRef>; units: Map<string, UnitRef>; existingCodes: Set<string> },
  duplicates: ImportDuplicate,
): ProductImportResult {
  const rows: ImportedProduct[] = [];
  const errors = [...input.errors];
  let skipped = 0;
  const firstRow = new Map<string, number>();
  for (const p of input.parsed) {
    const type = lookups.types.get(p.typeCode.toLowerCase());
    const group = lookups.groups.get(p.groupCode.toLowerCase());
    const unit = lookups.units.get(p.unitCode.toLowerCase());
    if (!type) { errors.push({ row: p.row, message: `Không tìm thấy loại hàng hóa "${p.typeCode}" (hoặc đã ngưng dùng)` }); continue; }
    if (!group) { errors.push({ row: p.row, message: `Không tìm thấy nhóm hàng hóa "${p.groupCode}" (hoặc đã ngưng dùng)` }); continue; }
    if (group.productTypeId !== type.id) { errors.push({ row: p.row, message: `Nhóm "${p.groupCode}" không thuộc loại "${p.typeCode}"` }); continue; }
    if (!unit) { errors.push({ row: p.row, message: `Không tìm thấy đơn vị tính "${p.unitCode}" (hoặc đã ngưng dùng)` }); continue; }

    const code = p.product.code.toLowerCase();
    if (firstRow.has(code)) { errors.push({ row: p.row, message: `Trùng mã sản phẩm với dòng ${firstRow.get(code)}` }); continue; }
    firstRow.set(code, p.row);
    if (lookups.existingCodes.has(code)) {
      if (duplicates === ImportDuplicate.Skip) { skipped++; continue; }
      errors.push({ row: p.row, message: `Mã sản phẩm "${p.product.code}" đã tồn tại` });
      continue;
    }
    rows.push({ ...p.product, productGroupId: group.id, unitId: unit.id, row: p.row, productGroupName: group.name, unitName: unit.name });
  }
  return { rows, errors: errors.sort((a, b) => a.row - b.row), skipped, totalRows: input.totalRows };
}

/** File mẫu để người dùng điền rồi import. */
export async function buildProductImportTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Danh sách sản phẩm");
  sheet.columns = [
    { header: "Mã sản phẩm", key: "code", width: 18 }, { header: "Tên sản phẩm", key: "name", width: 30 },
    { header: "Mã loại", key: "type", width: 18 }, { header: "Mã nhóm", key: "group", width: 18 }, { header: "Mã đơn vị tính", key: "unit", width: 16 },
    { header: "Mô tả", key: "description", width: 30 },
    { header: "Đặc tính", key: "attributes", width: 40 },
    { header: "Giá bán (VND)", key: "salePrice", width: 18, style: { numFmt: "#,##0" } },
    { header: "URL ảnh", key: "imageUrl", width: 46 },
  ];
  sheet.addRow({ code: "AO-THUN", name: "Áo thun SASCO", type: "HANG-MIEN-THUE", group: "THOI-TRANG", unit: "CAI", description: "", attributes: "Size: S|M|L; Màu: Đỏ|Xanh", salePrice: 250000 });
  const guide = wb.addWorksheet("Hướng dẫn");
  guide.columns = [{ header: "Cột", width: 24 }, { header: "Cách nhập", width: 96 }];
  guide.addRows([
    ["Mã loại, nhóm, đơn vị", "Dùng các mã đang hoạt động trong danh mục SASCO."],
    ["Đặc tính", "Nhập ít nhất một đặc tính, ví dụ Khối lượng: 200 g. SASCO tự sinh SKU theo các giá trị đã nhập."],
    ["Giá bán (VND)", "Nhập số nguyên dương. Giá được áp dụng cho tất cả SKU sinh từ dòng sản phẩm."],
    ["URL ảnh", "Dán liên kết trực tiếp đến ảnh (ưu tiên HTTPS). Ảnh được tải từ liên kết khi hiển thị. Có thể để trống."],
  ]);
  styleHeaderRow(guide);
  styleHeaderRow(sheet);
  return workbookToBuffer(wb);
}

export interface ProductExportRow {
  code: string; name: string; productTypeName: string | null; productGroupName: string | null; unitName: string; status: ProductStatus;
  skuCount: number; description: string; attributes: ProductAttribute[]; createdByName: string; createdAt: Date; updatedAt: Date;
}

const STATUS_LABEL: Record<ProductStatus, string> = { [ProductStatus.Active]: "Kích hoạt", [ProductStatus.Discontinued]: "Ngừng bán" };

/** Danh sách sản phẩm → file Excel. */
export async function buildProductExport(rows: ProductExportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Sản phẩm");
  sheet.columns = [
    { header: "Mã sản phẩm", key: "code", width: 18 }, { header: "Tên sản phẩm", key: "name", width: 32 },
    { header: "Loại hàng hóa", key: "productTypeName", width: 20 }, { header: "Nhóm hàng hóa", key: "productGroupName", width: 20 },
    { header: "Đơn vị tính", key: "unitName", width: 14 }, { header: "Trạng thái", key: "status", width: 12 },
    { header: "Số SKU", key: "skuCount", width: 10, style: { numFmt: "#,##0" } }, { header: "Đặc tính", key: "attributes", width: 36 },
    { header: "Mô tả", key: "description", width: 32 }, { header: "Người tạo", key: "createdByName", width: 20 },
    { header: "Ngày tạo", key: "createdAt", width: 18, style: { numFmt: "dd/mm/yyyy hh:mm" } }, { header: "Ngày cập nhật", key: "updatedAt", width: 18, style: { numFmt: "dd/mm/yyyy hh:mm" } },
  ];
  for (const r of rows) sheet.addRow({ ...r, status: STATUS_LABEL[r.status], attributes: attributesToText(r.attributes), productTypeName: r.productTypeName ?? "", productGroupName: r.productGroupName ?? "" });
  styleHeaderRow(sheet);
  return workbookToBuffer(wb);
}
