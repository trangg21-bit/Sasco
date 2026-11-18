import type { CategoryKind } from "@/types/category.types";

export enum SkuApi {
  Base = "/skus",
  Products = "/skus/products",
  Generate = "/skus/generate",
}

/** Route trả về SKU đang hoạt động theo từ khóa; mỗi tính năng có route riêng để kiểm tra đúng quyền của tính năng đó. */
export enum SkuOptionsRoute {
  Skus = "/skus/options",
  Rfid = "/rfid/skus",
  Receipts = "/receipts/skus",
  Inventory = "/inventory/skus",
}

export enum SkuQueryKey {
  Products = "sku-products",
  Options = "sku-options",
  CategoryOptions = "sku-category-options",
}

/** Route danh mục (loại / nhóm / đơn vị tính) cho form tạo SKU, kiểm tra quyền SKU thay vì quyền danh mục. */
export const skuCategoryPath = (kind: CategoryKind) => `${SkuApi.Base}/categories/${kind}`;

export enum SkuFilterKey {
  Query = "q",
  Product = "productId",
  Active = "active",
}

/** Khóa field của form tạo SKU tự động. */
export enum GenerateSkuField {
  ProductCode = "productCode",
  ProductName = "productName",
  ProductGroup = "productGroupId",
  UnitId = "unitId",
  Description = "description",
  Attributes = "attributes",
}

/** Khóa field của một đặc tính trong form tạo SKU. `Values` nhập dạng chuỗi, các giá trị cách nhau bằng dấu phẩy. */
export enum AttributeField {
  Name = "name",
  Values = "values",
  CostPrice = "costPrice",
  Price = "price",
}

export enum UpdateSkuField {
  Name = "name",
  Barcode = "barcode",
  Active = "active",
}

export const ATTRIBUTE_VALUE_SEPARATOR = ",";
export const MAX_ATTRIBUTES = 5;
export const MAX_ATTRIBUTE_VALUES = 20;
/** Khớp backend `MAX_VARIANTS`. */
export const MAX_SKU_VARIANTS = 500;
export const PRODUCT_CODE_PATTERN = "^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$";
export const SKU_OPTIONS_STALE_MS = 30_000;

