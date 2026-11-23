import { Shapes, type LucideIcon } from "lucide-react";

/** Mục cha của menu có mục con. Mục con khai báo `parent: NavGroupKey.X` trong `nav.ts`. */
export enum NavGroupKey {
  Categories = "categories",
}

export const NAV_GROUPS: Record<NavGroupKey, { label: string; icon: LucideIcon }> = {
  [NavGroupKey.Categories]: { label: "Danh mục", icon: Shapes },
};

/**
 * Nhóm nghiệp vụ của menu, khai báo theo thứ tự trong bảng phân công POC (từ trên xuống).
 * Mỗi mục trong `nav.ts` khai báo `section`; tiêu đề nhóm hiện khi chuyển sang nhóm khác.
 */
export enum NavSection {
  Admin = "admin",
  Catalog = "catalog",
  Receiving = "receiving",
  Monitoring = "monitoring",
  Sales = "sales",
  Stocktake = "stocktake",
}

export const NAV_SECTION_LABEL: Record<NavSection, string> = {
  [NavSection.Admin]: "Quản trị & phiên giao ca",
  [NavSection.Catalog]: "Danh mục, sản phẩm & SKU",
  [NavSection.Receiving]: "RFID & nhập hàng",
  [NavSection.Monitoring]: "Giám sát",
  [NavSection.Sales]: "Bán hàng miễn thuế",
  [NavSection.Stocktake]: "Kiểm kê & chốt ca",
};
