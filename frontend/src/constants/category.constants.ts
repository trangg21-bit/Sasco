import { CategoryKind } from "@/types/category.types";

export enum CategoryApi {
  Base = "/categories",
}

/** Phần cuối của route một mục: `/categories/<kind>/<id>/<action>`. */
export enum CategoryAction {
  Active = "active",
  Options = "options",
}

export const categoryPath = (kind: CategoryKind, id?: string, action?: CategoryAction) =>
  `${CategoryApi.Base}/${kind}${id ? `/${id}` : ""}${action ? `/${action}` : ""}`;

export enum CategoryQueryKey {
  Options = "category-options",
}

/** Khóa ô lọc, trùng tên tham số của API. */
export enum CategoryFilterKey {
  Query = "q",
  Active = "active",
  ProductType = "productTypeId",
}

/** Khóa field của form thêm / sửa danh mục. */
export enum CategoryField {
  Code = "code",
  Name = "name",
  Description = "description",
  SortOrder = "sortOrder",
  Active = "active",
  ProductType = "productTypeId",
  Symbol = "symbol",
  UnitIds = "unitIds",
}

export const CODE_PATTERN = "^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$";
export const CODE_MAX_LENGTH = 30;
export const DESCRIPTION_MAX_LENGTH = 500;
export const SYMBOL_MAX_LENGTH = 10;
export const MAX_SORT_ORDER = 100000;
export const CATEGORY_OPTIONS_STALE_MS = 30_000;

/** Chữ hiển thị riêng của từng danh mục. */
export interface CategoryText {
  /** Tên mục menu và tiêu đề trang */
  title: string;
  description: string;
  /** Dùng trong nhãn nút / thông báo: "loại hàng hóa", "nhóm hàng hóa", "đơn vị tính" */
  singular: string;
  nameMaxLength: number;
  searchPlaceholder: string;
}

export const CATEGORY_TEXT: Record<CategoryKind, CategoryText> = {
  [CategoryKind.ProductTypes]: {
    title: "Loại hàng hóa",
    description: "Phân loại cấp cao của hàng hóa (vd. Hàng miễn thuế, Đồ uống). Mỗi loại gồm nhiều nhóm.",
    singular: "loại hàng hóa",
    nameMaxLength: 150,
    searchPlaceholder: "Mã hoặc tên loại hàng hóa",
  },
  [CategoryKind.ProductGroups]: {
    title: "Nhóm hàng hóa",
    description: "Nhóm hàng thuộc một loại hàng hóa (vd. Rượu, Nước hoa). Sản phẩm chọn nhóm, loại được suy ra từ nhóm.",
    singular: "nhóm hàng hóa",
    nameMaxLength: 150,
    searchPlaceholder: "Mã hoặc tên nhóm hàng hóa",
  },
  [CategoryKind.Units]: {
    title: "Đơn vị tính",
    description: "Đơn vị tính của sản phẩm (vd. Chai, Hộp, Thùng).",
    singular: "đơn vị tính",
    nameMaxLength: 50,
    searchPlaceholder: "Mã hoặc tên đơn vị tính",
  },
};
