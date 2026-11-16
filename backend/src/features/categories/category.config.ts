import { CategoryKind } from "./entities/category.entity";

/** Trường ghi của một danh mục: tên thuộc tính (client) → tên cột. `code` chỉ ghi khi tạo mới, không đổi sau đó. */
export interface WriteField { field: string; column: string }

/** Cấu hình riêng của từng danh mục, để một service / controller dùng chung cho cả ba. */
export interface CategoryConfig {
  table: string;
  /** Tên hiển thị trong thông báo lỗi */
  label: string;
  /** Cột (ngoài `code`) được ghi khi tạo / sửa */
  fields: WriteField[];
  /** Phần SELECT thêm cho danh sách / chi tiết (dùng alias `c` cho bảng chính, `t` cho loại của nhóm) */
  selectExtra: string;
  join: string;
  /** Biểu thức đếm số bản ghi đang dùng, dùng alias `c` */
  usage: string;
  /** Cột client được phép sắp xếp → biểu thức SQL */
  sortable: Record<string, string>;
  defaultOrder: string;
}

const COMMON_SORTABLE = { code: "c.code", name: "c.name", active: "c.active", createdAt: "c.created_at", updatedAt: "c.updated_at", usageCount: `"usageCount"` };

const COUNT_PRODUCTS = (column: string) => `(SELECT count(*) FROM sasco.products p WHERE p.${column} = c.id AND p.deleted_at IS NULL)`;

export const CATEGORY_CONFIG: Record<CategoryKind, CategoryConfig> = {
  [CategoryKind.ProductTypes]: {
    table: "product_types",
    label: "loại hàng hóa",
    fields: [{ field: "name", column: "name" }, { field: "description", column: "description" }, { field: "sortOrder", column: "sort_order" }, { field: "active", column: "active" }],
    selectExtra: `, c.sort_order AS "sortOrder"`,
    join: "",
    usage: `${COUNT_PRODUCTS("product_type_id")} + (SELECT count(*) FROM sasco.product_groups g WHERE g.product_type_id = c.id AND g.deleted_at IS NULL)`,
    sortable: { ...COMMON_SORTABLE, sortOrder: "c.sort_order" },
    defaultOrder: "c.sort_order, c.name",
  },
  [CategoryKind.ProductGroups]: {
    table: "product_groups",
    label: "nhóm hàng hóa",
    fields: [{ field: "productTypeId", column: "product_type_id" }, { field: "name", column: "name" }, { field: "description", column: "description" }, { field: "sortOrder", column: "sort_order" }, { field: "active", column: "active" }],
    selectExtra: `, c.sort_order AS "sortOrder", c.product_type_id AS "productTypeId", t.code AS "productTypeCode", t.name AS "productTypeName",
      COALESCE((SELECT array_agg(pgu.unit_id::text) FROM sasco.product_group_units pgu WHERE pgu.product_group_id = c.id), ARRAY[]::text[]) AS "unitIds",
      COALESCE((SELECT string_agg(u.name, ', ' ORDER BY u.name) FROM sasco.product_group_units pgu JOIN sasco.units u ON u.id = pgu.unit_id WHERE pgu.product_group_id = c.id), '') AS "unitNames"`,
    join: "JOIN sasco.product_types t ON t.id = c.product_type_id",
    usage: COUNT_PRODUCTS("product_group_id"),
    sortable: { ...COMMON_SORTABLE, sortOrder: "c.sort_order", productTypeName: "t.name" },
    defaultOrder: "t.sort_order, t.name, c.sort_order, c.name",
  },
  [CategoryKind.Units]: {
    table: "units",
    label: "đơn vị tính",
    fields: [{ field: "name", column: "name" }, { field: "symbol", column: "symbol" }, { field: "description", column: "description" }, { field: "active", column: "active" }],
    selectExtra: `, c.symbol`,
    join: "",
    usage: COUNT_PRODUCTS("unit_id"),
    sortable: { ...COMMON_SORTABLE, symbol: "c.symbol" },
    defaultOrder: "c.name",
  },
};
