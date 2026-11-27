import { SoftDeleteEntity } from "../../../common/entities";

/** Ba danh mục dùng chung một khuôn; giá trị là đoạn đường dẫn `/api/categories/<kind>`. */
export enum CategoryKind {
  ProductTypes = "product-types",
  ProductGroups = "product-groups",
  Units = "units",
}

/** Phần chung của cả ba bảng (`product_types`, `product_groups`, `units`). */
export class Category extends SoftDeleteEntity {
  code!: string;
  name!: string;
  description!: string;
  active!: boolean;
}

export class ProductType extends Category {
  sortOrder!: number;
}

/** Nhóm hàng hóa thuộc đúng một loại. */
export class ProductGroup extends Category {
  productTypeId!: string;
  sortOrder!: number;
}

export class Unit extends Category {
  symbol!: string | null;
}

/** Dòng danh sách / chi tiết: thêm số bản ghi đang dùng danh mục này (và thông tin loại cho nhóm). */
export type CategoryView = Category & {
  sortOrder?: number;
  symbol?: string | null;
  productTypeId?: string;
  productTypeCode?: string;
  productTypeName?: string;
  unitIds?: string[];
  unitNames?: string;
  /** Số sản phẩm (và nhóm, với loại) đang dùng; > 0 thì không xóa được */
  usageCount: number;
};

/** Dùng cho ô chọn ở các màn hình khác (tạo SKU…). */
export interface CategoryOption {
  id: string;
  code: string;
  name: string;
  /** Chỉ có với nhóm hàng hóa */
  productTypeId?: string;
  productTypeName?: string;
  unitIds?: string[];
}
