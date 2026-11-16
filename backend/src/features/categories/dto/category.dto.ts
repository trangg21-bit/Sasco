import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { CategoryKind } from "../entities/category.entity";

const id = z.string().uuid("Mã định danh không hợp lệ");
const optionalId = id.optional().or(z.literal("").transform(() => undefined));

const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,29}$/, "Mã chỉ gồm A–Z, 0–9, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)");
const description = z.string().trim().max(500, "Mô tả tối đa 500 ký tự").default("");
const active = z.boolean().default(true);
const sortOrder = z.number().int("Thứ tự phải là số nguyên").min(0, "Thứ tự không được âm").max(100000).default(0);
const name = (max: number) => z.string().trim().min(1, "Nhập tên").max(max, `Tên tối đa ${max} ký tự`);

/** Thân yêu cầu tạo mới theo từng danh mục. */
export const createSchemas = {
  [CategoryKind.ProductTypes]: z.object({ code, name: name(150), description, sortOrder, active }).strict(),
  [CategoryKind.ProductGroups]: z.object({ code, productTypeId: id, unitIds: z.array(id).optional().default([]), name: name(150), description, sortOrder, active }).strict(),
  [CategoryKind.Units]: z.object({ code, name: name(50), symbol: z.string().trim().max(10, "Ký hiệu tối đa 10 ký tự").nullish().transform(v => v || null), description, active }).strict(),
} as const;

/** Thân yêu cầu sửa: giống tạo mới nhưng không có `code` (mã không đổi sau khi tạo). */
export const updateSchemas = {
  [CategoryKind.ProductTypes]: createSchemas[CategoryKind.ProductTypes].omit({ code: true }),
  [CategoryKind.ProductGroups]: createSchemas[CategoryKind.ProductGroups].omit({ code: true }),
  [CategoryKind.Units]: createSchemas[CategoryKind.Units].omit({ code: true }),
} as const;

export const kindSchema = z.nativeEnum(CategoryKind);
export const categoryIdSchema = id;
export const categoryActiveSchema = z.object({ active: z.boolean() }).strict();

export const categoryListQuery = z.object({
  q: optionalText(),
  active: z.enum(["true", "false"]).optional().transform(v => (v === undefined ? undefined : v === "true")),
  /** Chỉ dùng với nhóm hàng hóa */
  productTypeId: optionalId,
  sorting: sortingQuery,
  ...pageQuery,
});

/** Ô chọn: danh mục đang dùng; nhóm có thể lọc theo loại; đơn vị tính có thể lọc theo nhóm. */
export const categoryOptionsQuery = z.object({ productTypeId: optionalId, productGroupId: optionalId });

export type CategoryInput = Record<string, unknown>;
export type CategoryListQuery = z.infer<typeof categoryListQuery>;
export type CategoryOptionsQuery = z.infer<typeof categoryOptionsQuery>;
