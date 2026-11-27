import type { Ref } from "react";
import { CommonTable, type CommonTableHandle, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { activeLabel } from "@/constants/status.constants";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { categoryService } from "@/services/category.service";
import { CategoryKind, type Category } from "@/types/category.types";

const key = keyOf<Category>();

/** Cột của từng danh mục: phần chung + cột riêng (loại của nhóm, ký hiệu của đơn vị tính, thứ tự). */
function columnsOf(kind: CategoryKind): TableColumn<Category>[] {
  return [
    { key: key("code"), title: "Mã", primary: true, allowCopy: true },
    { key: key("name"), title: "Tên", maxLength: 40 },
    ...(kind === CategoryKind.ProductGroups ? [
      { key: key("productTypeName"), title: "Loại hàng hóa" },
      { key: key("unitNames"), title: "Đơn vị tính áp dụng", sortable: false, maxLength: 30 },
    ] : []),
    ...(kind === CategoryKind.Units ? [{ key: key("symbol"), title: "Ký hiệu", render: (c: Category) => c.symbol }] : []),
    { key: key("description"), title: "Mô tả", maxLength: 40, sortable: false },
    ...(kind !== CategoryKind.Units ? [{ key: key("sortOrder"), title: "Thứ tự", type: "number" as const }] : []),
    { key: key("active"), title: "Trạng thái", render: (c: Category) => <StatusBadge status={activeLabel(c.active)} tone={c.active ? "success" : "neutral"} /> },
    { key: key("usageCount"), title: "Đang được dùng", type: "number" },
    { key: key("updatedAt"), title: "Cập nhật", type: "datetime" },
  ];
}

/** Bảng danh mục phân trang phía server; thao tác cuối dòng do nơi dùng truyền vào. */
export function CategoryTable({ kind, tableRef, params, actions, onRowClick, onLoaded }: {
  kind: CategoryKind;
  tableRef: Ref<CommonTableHandle<Category>>;
  params: FilterValues;
  actions: RowAction<Category>[];
  onRowClick: (category: Category) => void;
  onLoaded: (rows: Category[]) => void;
}) {
  return (
    <CommonTable<Category>
      ref={tableRef}
      rowKey="id"
      columns={columnsOf(kind)}
      params={params}
      minWidth={980}
      actions={actions}
      onRowClick={onRowClick}
      onLoaded={onLoaded}
      fetcher={async (req) => {
        const page = await categoryService.list(kind, { ...params, ...pageOf(req), sorting: req.sorting });
        return { totalCount: page.total, items: page.items };
      }}
    />
  );
}
