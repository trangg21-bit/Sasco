/** Một đặc tính của sản phẩm và các giá trị có thể chọn, vd `{ name: "Size", values: ["S", "M"], costPrice: 150000, price: 250000 }`. */
export interface ProductAttribute {
  name: string;
  values: string[];
  costPrice?: number | null;
  price?: number | null;
}

/** Khớp `SkuView` của backend: một SKU kèm thông tin sản phẩm. */
export interface Sku {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  /** Loại / nhóm hàng hóa của sản phẩm (trống với sản phẩm tạo trước khi có danh mục) */
  productTypeName: string | null;
  productGroupName: string | null;
  code: string;
  name: string;
  /** Tổ hợp giá trị của SKU này, vd `{ Size: "S", Màu: "Đỏ" }` */
  attributes: Record<string, string>;
  barcode: string | null;
  active: boolean;
  price: number | null;
  costPrice: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SkuProduct {
  id: string;
  code: string;
  name: string;
  unit: string;
  attributes: ProductAttribute[];
}

/** SKU rút gọn cho ô chọn ở các màn hình khác. */
export interface SkuOption {
  id: string;
  code: string;
  name: string;
}

export interface GenerateSkuInput {
  productCode: string;
  productName: string;
  /** Nhóm hàng hóa (loại được suy ra từ nhóm) và đơn vị tính: chọn từ danh mục đang dùng */
  productGroupId: string;
  unitId: string;
  description: string;
  attributes: ProductAttribute[];
}

export interface GenerateSkuResult {
  productId: string;
  created: number;
  skipped: number;
}

export interface UpdateSkuInput {
  name: string;
  barcode: string | null;
  active: boolean;
}
