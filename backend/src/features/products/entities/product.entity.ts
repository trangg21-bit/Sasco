import { SoftDeleteEntity } from "../../../common/entities";
import type { ProductAttribute } from "../../skus/entities/sku.entity";

/** Trạng thái kinh doanh của sản phẩm; lưu bằng cột `products.active` (true = Kích hoạt). */
export enum ProductStatus {
  Active = "active",
  Discontinued = "discontinued",
}

/** Bảng `sasco.products`. */
export class Product extends SoftDeleteEntity {
  code!: string;
  name!: string;
  image!: string | null;
  /** Tên đơn vị tính tại thời điểm lưu (giữ cho dữ liệu cũ chưa có `unitId`) */
  unit!: string;
  unitId!: string | null;
  productTypeId!: string | null;
  productGroupId!: string | null;
  description!: string;
  attributes!: ProductAttribute[];
  active!: boolean;
}

/** Dòng danh sách / chi tiết: thêm tên danh mục, trạng thái dạng enum và số SKU. */
export interface ProductView extends Omit<Product, "active"> {
  status: ProductStatus;
  unitName: string;
  productTypeName: string | null;
  productGroupName: string | null;
  skuCount: number;
  skus?: ProductSkuView[];
}

/** SKU của sản phẩm (trong chi tiết sản phẩm). */
export interface ProductSkuView {
  id: string;
  code: string;
  name: string;
  attributes: Record<string, string>;
  barcode: string | null;
  active: boolean;
  price: number | null;
  costPrice: number | null;
}

/** Số liệu tổng hợp cho các thẻ KPI, theo bộ lọc đang áp dụng (không tính bộ lọc trạng thái). */
export interface ProductSummary {
  total: number;
  active: number;
  discontinued: number;
  skuCount: number;
}
