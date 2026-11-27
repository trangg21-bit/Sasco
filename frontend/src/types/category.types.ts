/** Ba danh mục dùng chung một khuôn; giá trị là đoạn đường dẫn `/api/categories/<kind>`. */
export enum CategoryKind {
  ProductTypes = "product-types",
  ProductGroups = "product-groups",
  Units = "units",
}

/** Khớp `CategoryView` của backend. Trường riêng chỉ có ở một số danh mục (ghi chú từng trường). */
export interface Category {
  id: string;
  code: string;
  name: string;
  description: string;
  active: boolean;
  /** Số sản phẩm (và nhóm, với loại) đang dùng; > 0 thì không xóa được */
  usageCount: number;
  /** Loại và nhóm */
  sortOrder?: number | undefined;
  /** Đơn vị tính */
  symbol?: string | null | undefined;
  /** Nhóm hàng hóa: loại mà nhóm thuộc về */
  productTypeId?: string | undefined;
  productTypeCode?: string | undefined;
  productTypeName?: string | undefined;
  /** Nhóm hàng hóa: danh sách đơn vị tính được cấu hình cho nhóm */
  unitIds?: string[] | undefined;
  unitNames?: string | undefined;
  createdAt: string;
  updatedAt: string;
}

/** Mục trong ô chọn danh mục (đang dùng). */
export interface CategoryOption {
  id: string;
  code: string;
  name: string;
  /** Chỉ có với nhóm hàng hóa */
  productTypeId?: string | undefined;
  productTypeName?: string | undefined;
  /** Danh sách ID đơn vị tính được cấu hình cho nhóm */
  unitIds?: string[] | undefined;
}

/** Thân yêu cầu thêm mới / sửa; `code` chỉ gửi khi thêm mới. */
export interface CategoryInput {
  code?: string | undefined;
  name: string;
  description: string;
  active: boolean;
  sortOrder?: number | undefined;
  symbol?: string | null | undefined;
  productTypeId?: string | undefined;
  unitIds?: string[] | undefined;
}
