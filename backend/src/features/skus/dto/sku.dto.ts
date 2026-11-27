import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";

const id = z.string().uuid("Mã định danh không hợp lệ");
const optionalId = id.optional().or(z.literal("").transform(() => undefined));
const text = (label: string, max: number) => z.string().trim().min(1, `Nhập ${label}`).max(max, `${label} tối đa ${max} ký tự`);

const attributeSchema = z.object({
  name: text("tên đặc tính", 50),
  values: z.array(text("giá trị", 50)).min(1, "Mỗi đặc tính cần ít nhất một giá trị").max(20, "Mỗi đặc tính tối đa 20 giá trị"),
  costPrice: z.number().int().nonnegative("Giá nhập phải là số nguyên không âm").nullish().transform(v => v ?? null),
  price: z.number().int().positive("Giá bán phải là số nguyên dương").nullish().transform(v => v ?? null),
}).strict().refine(a => new Set(a.values.map(v => v.toLowerCase())).size === a.values.length, "Giá trị của một đặc tính không được trùng nhau");

/** Danh sách đặc tính của sản phẩm: tối thiểu 1, tối đa 10 đặc tính. Giá trị của cùng một đặc tính không được trùng nhau. */
export const attributesSchema = z.array(attributeSchema).min(1, "Vui lòng thêm ít nhất một đặc tính sản phẩm").max(10, "Tối đa 10 đặc tính")
  .refine(attrs => {
    const map = new Map<string, Set<string>>();
    for (const a of attrs) {
      const key = a.name.trim().toLowerCase();
      const seen = map.get(key) ?? new Set<string>();
      for (const v of a.values) {
        const valKey = v.trim().toLowerCase();
        if (seen.has(valKey)) return false;
        seen.add(valKey);
      }
      map.set(key, seen);
    }
    return true;
  }, { message: "Giá trị của cùng một đặc tính không được trùng nhau" });

/** Tạo (hoặc cập nhật) sản phẩm theo mã rồi tự động sinh các SKU còn thiếu từ đặc tính. */
export const generateSkuSchema = z.object({
  productCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,29}$/, "Mã sản phẩm chỉ gồm A–Z, 0–9, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)"),
  productName: text("tên sản phẩm", 150),
  /** Nhóm hàng hóa (suy ra loại hàng hóa) và đơn vị tính: chọn từ danh mục đang dùng */
  productGroupId: id,
  unitId: id,
  description: z.string().trim().max(500).default(""),
  attributes: z.array(attributeSchema).max(10, "Tối đa 10 đặc tính").default([]),
}).strict().refine(v => {
  const map = new Map<string, Set<string>>();
  for (const a of v.attributes) {
    const key = a.name.trim().toLowerCase();
    const seen = map.get(key) ?? new Set<string>();
    for (const val of a.values) {
      const valKey = val.trim().toLowerCase();
      if (seen.has(valKey)) return false;
      seen.add(valKey);
    }
    map.set(key, seen);
  }
  return true;
}, { message: "Giá trị của cùng một đặc tính không được trùng nhau", path: ["attributes"] });

export const updateSkuSchema = z.object({
  name: text("tên SKU", 250),
  barcode: z.string().trim().max(50).nullish().transform(v => v || null),
  active: z.boolean().optional(),
}).strict();

export const skuListQuery = z.object({
  q: optionalText(),
  productId: optionalId,
  active: z.enum(["true", "false"]).optional().transform(v => (v === undefined ? undefined : v === "true")),
  sorting: sortingQuery,
  ...pageQuery,
});

/** Ô chọn danh mục khi tạo SKU: nhóm có thể lọc theo loại. */
export const skuCategoryOptionsQuery = z.object({ productTypeId: optionalId });

/** Tìm SKU cho ô chọn: từ khóa theo mã / tên, có thể lọc SKU chưa gán RFID. */
export const skuOptionsQuery = z.object({
  q: optionalText(60),
  unassigned: z.enum(["true", "false"]).optional().transform(v => v === "true"),
});

export const skuIdSchema = id;
export type GenerateSkuInput = z.infer<typeof generateSkuSchema>;
export type UpdateSkuInput = z.infer<typeof updateSkuSchema>;
export type SkuListQuery = z.infer<typeof skuListQuery>;
export type SkuOptionsQuery = z.infer<typeof skuOptionsQuery>;
