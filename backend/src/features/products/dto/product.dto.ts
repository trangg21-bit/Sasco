import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { attributesSchema } from "../../skus/dto/sku.dto";
import { ProductStatus } from "../entities/product.entity";

export const MAX_IMPORT_ROWS = 1000;

const id = z.string().uuid("Mã định danh không hợp lệ");
const optionalId = id.optional().or(z.literal("").transform(() => undefined));

/** Thân yêu cầu tạo sản phẩm (nhập tay hoặc từng dòng import). Loại hàng hóa được suy ra từ nhóm. */
export const productSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,29}$/, "Mã sản phẩm chỉ gồm A–Z, 0–9, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)"),
  name: z.string().trim().min(1, "Nhập tên sản phẩm").max(150, "Tên sản phẩm tối đa 150 ký tự"),
  productGroupId: id,
  unitId: id,
  image: z.string().max(300_000, "Ảnh không hợp lệ hoặc quá lớn").nullable().optional(),
  description: z.string().trim().max(500, "Mô tả tối đa 500 ký tự").default(""),
  attributes: attributesSchema,
  /** Tạo luôn các SKU từ đặc tính */
  generateSkus: z.boolean().default(false),
}).strict();

/** Sửa sản phẩm: mọi trường trừ mã (mã SKU được sinh từ mã sản phẩm nên không đổi) và cờ tạo SKU. */
export const updateProductSchema = productSchema.omit({ code: true, generateSkus: true });

export const productStatusSchema = z.object({ status: z.nativeEnum(ProductStatus) }).strict();

const filterShape = {
  q: optionalText(),
  productTypeId: optionalId,
  productGroupId: optionalId,
  unitId: optionalId,
  status: z.nativeEnum(ProductStatus).optional().or(z.literal("").transform(() => undefined)),
};

export const productListQuery = z.object({ ...filterShape, sorting: sortingQuery, ...pageQuery });
/** Bộ lọc dùng cho tổng hợp KPI và xuất Excel (không phân trang). */
export const productFilterQuery = z.object({ ...filterShape, sorting: sortingQuery });

/** Danh mục (product-types | product-groups | units) cho form sản phẩm; nhóm có thể lọc theo loại. */
export const productCategoryOptionsQuery = z.object({ productTypeId: optionalId });

export enum ImportDuplicate {
  Error = "error",
  Skip = "skip",
}

export const importQuery = z.object({ duplicates: z.nativeEnum(ImportDuplicate).default(ImportDuplicate.Error) }).strict();

/** Các dòng đã kiểm tra, gửi lại để ghi. Server kiểm tra lại toàn bộ trước khi ghi. */
export const importProductSchema = productSchema.extend({
  salePrice: z.number().int("Giá bán phải là số nguyên (VND).")
    .positive("Giá bán phải lớn hơn 0.")
    .max(999_999_999_999_999, "Giá bán tối đa 15 chữ số.").optional(),
  imageUrl: z.string().trim().max(2048).url().refine(value => {
    const url = URL.parse(value);
    return !!url && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  }, "URL ảnh phải dùng HTTP hoặc HTTPS").optional(),
});
export const importCommitSchema = z.object({ rows: z.array(importProductSchema).min(1, "Không có dòng nào để thêm").max(MAX_IMPORT_ROWS, `Tối đa ${MAX_IMPORT_ROWS} dòng`) }).strict();

export const productIdSchema = id;
export type ProductInput = z.infer<typeof productSchema>;
export type ImportProductInput = z.infer<typeof importProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductListQuery = z.infer<typeof productListQuery>;
export type ProductFilterQuery = z.infer<typeof productFilterQuery>;
export type ImportQuery = z.infer<typeof importQuery>;
