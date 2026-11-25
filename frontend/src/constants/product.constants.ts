import type { Tone } from "@/components/app/StatusBadge";
import type { CategoryKind } from "@/types/category.types";
import { ImportDuplicate, ProductStatus } from "@/types/product.types";

export enum ProductApi {
  Base = "/products",
  Summary = "/products/summary",
  Export = "/products/export",
  ImportTemplate = "/products/import-template",
  Import = "/products/import",
  ImportCommit = "/products/import/commit",
  UploadImage = "/products/upload-image",
}

export enum ProductAction {
  Status = "status",
}

/** `/products/:id` hoặc `/products/:id/<action>`. */
export const productPath = (id: string, action?: ProductAction) => (action ? `${ProductApi.Base}/${id}/${action}` : `${ProductApi.Base}/${id}`);

/** Danh mục (loại / nhóm / đơn vị tính) cho form và bộ lọc sản phẩm, kiểm tra quyền sản phẩm thay vì quyền danh mục. */
export const productCategoryPath = (kind: CategoryKind) => `${ProductApi.Base}/categories/${kind}`;

export enum ProductFile {
  Export = "danh-sach-san-pham.xlsx",
  ImportTemplate = "mau-import-san-pham.xlsx",
}

export enum ProductQueryKey {
  Summary = "product-summary",
  CategoryOptions = "product-category-options",
  Detail = "product-detail",
}

/** Khóa ô lọc; trùng tên tham số của API. */
export enum ProductFilterKey {
  Query = "q",
  ProductType = "productTypeId",
  ProductGroup = "productGroupId",
  Unit = "unitId",
  Status = "status",
}

/** Khóa field của form sản phẩm. */
export enum ProductField {
  Code = "code",
  Name = "name",
  Image = "image",
  ProductGroup = "productGroupId",
  UnitId = "unitId",
  Description = "description",
  Attributes = "attributes",
  GenerateSkus = "generateSkus",
}

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  [ProductStatus.Active]: "Kích hoạt",
  [ProductStatus.Discontinued]: "Ngừng bán",
};

export const PRODUCT_STATUS_TONE: Record<ProductStatus, Tone> = {
  [ProductStatus.Active]: "success",
  [ProductStatus.Discontinued]: "neutral",
};

/** Dùng cho cột trạng thái của CommonTable / ViewDialog. */
export const PRODUCT_STATUS_MAP = Object.fromEntries(
  Object.values(ProductStatus).map((s) => [s, { label: PRODUCT_STATUS_LABEL[s], tone: PRODUCT_STATUS_TONE[s] }]),
);

export const PRODUCT_STATUS_OPTIONS = Object.values(ProductStatus).map((s) => ({ value: s, label: PRODUCT_STATUS_LABEL[s] }));

export const IMPORT_DUPLICATE_LABEL: Record<ImportDuplicate, string> = {
  [ImportDuplicate.Error]: "Báo lỗi dòng có mã sản phẩm đã tồn tại",
  [ImportDuplicate.Skip]: "Bỏ qua dòng có mã sản phẩm đã tồn tại",
};

/** Giới hạn khớp backend. */
export const MAX_PRODUCT_IMPORT_ROWS = 1000;
export const PRODUCT_NAME_MAX_LENGTH = 150;
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 500;
export const PRODUCT_OPTIONS_STALE_MS = 30_000;
