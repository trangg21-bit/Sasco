import { SoftDeleteEntity } from "../../../common/entities";

/** Một đặc tính của sản phẩm và các giá trị có thể chọn kèm giá nhập/giá bán, vd `{ name: "Size", values: ["S", "M"], costPrice: 150000, price: 250000 }`. */
export interface ProductAttribute {
  name: string;
  values: string[];
  costPrice?: number | null;
  price?: number | null;
}

/** Bảng `sasco.products`. */
export class Product extends SoftDeleteEntity {
  code!: string;
  name!: string;
  unit!: string;
  description!: string;
  attributes!: ProductAttribute[];
  active!: boolean;
}

/** Bảng `sasco.skus`: mỗi tổ hợp giá trị đặc tính của một sản phẩm. */
export class Sku extends SoftDeleteEntity {
  productId!: string;
  code!: string;
  name!: string;
  /** Tổ hợp giá trị của SKU này, vd `{ "Size": "S", "Màu": "Đỏ" }` */
  attributes!: Record<string, string>;
  barcode!: string | null;
  active!: boolean;
  price!: number | null;
  costPrice!: number | null;
}

/** SKU kèm thông tin sản phẩm, dùng cho danh sách / chi tiết. */
export interface SkuView extends Sku {
  productCode: string;
  productName: string;
  unit: string;
  /** Loại / nhóm hàng hóa của sản phẩm (trống với sản phẩm tạo trước khi có danh mục) */
  productTypeName: string | null;
  productGroupName: string | null;
}

/** Dùng cho ô chọn SKU ở các màn hình khác (RFID, phiếu nhập). */
export interface SkuOption { id: string; code: string; name: string }
