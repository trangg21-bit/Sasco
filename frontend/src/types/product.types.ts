import type { ImportCheck } from "./import.types";
import type { ProductAttribute } from "./sku.types";

/** Khớp `ProductStatus` của backend (lưu bằng cột `products.active`). */
export enum ProductStatus {
  Active = "active",
  Discontinued = "discontinued",
}

/** Cách xử lý dòng có mã sản phẩm đã tồn tại khi import. */
export enum ImportDuplicate {
  Error = "error",
  Skip = "skip",
}

/** SKU của một sản phẩm (trong chi tiết sản phẩm). */
export interface ProductSku {
  id: string;
  code: string;
  name: string;
  attributes: Record<string, string>;
  barcode: string | null;
  active: boolean;
  price: number | null;
  costPrice: number | null;
}

/** Khớp `ProductView` của backend. `skus` chỉ có ở chi tiết. */
export interface Product {
  id: string;
  code: string;
  name: string;
  image?: string | null;
  unitName: string;
  unitId: string | null;
  /** Trống với sản phẩm tạo trước khi có danh mục */
  productTypeId: string | null;
  productTypeName: string | null;
  productGroupId: string | null;
  productGroupName: string | null;
  description: string;
  attributes: ProductAttribute[];
  status: ProductStatus;
  skuCount: number;
  skus?: ProductSku[];
  createdAt: string;
  updatedAt: string;
}

/** Số liệu của các thẻ KPI, theo bộ lọc đang áp dụng (không tính bộ lọc trạng thái). */
export interface ProductSummary {
  total: number;
  active: number;
  discontinued: number;
  skuCount: number;
}

export interface ProductInput {
  code: string;
  name: string;
  image?: string | null;
  /** Loại hàng hóa được suy ra từ nhóm */
  productGroupId: string;
  unitId: string;
  description: string;
  attributes: ProductAttribute[];
  /** Tạo luôn các SKU từ đặc tính */
  generateSkus: boolean;
}

/** Mã sản phẩm và việc tạo SKU chỉ định lúc thêm mới. */
export type UpdateProductInput = Omit<ProductInput, "code" | "generateSkus">;

/** Dòng hợp lệ của file import. */
export interface ImportProductInput extends ProductInput {
  salePrice?: number;
  imageUrl?: string;
}

export interface ImportedProduct extends ImportProductInput {
  row: number;
  productGroupName: string;
  unitName: string;
}

export interface ProductImportResult extends ImportCheck {
  rows: ImportedProduct[];
  skipped: number;
}

export interface ProductImportCommit {
  created: number;
  skusCreated: number;
}
