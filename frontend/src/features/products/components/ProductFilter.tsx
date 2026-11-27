import { useMemo } from "react";
import { FilterBar, type FilterField, type FilterValues } from "@/components/common";
import { PRODUCT_STATUS_OPTIONS, ProductFilterKey } from "@/constants/product.constants";
import type { CategoryOption } from "@/types/category.types";

interface Props {
  types: CategoryOption[];
  groups: CategoryOption[];
  units: CategoryOption[];
  onSearch: (values: FilterValues) => void;
}

/** Bộ lọc danh sách sản phẩm. Danh mục do trang cha cấp. */
export function ProductFilter({ types, groups, units, onSearch }: Props) {
  const filters = useMemo<FilterField[]>(() => [
    { key: ProductFilterKey.Query, label: "Tìm kiếm", type: "text", placeholder: "Mã hoặc tên sản phẩm", className: "w-72" },
    { key: ProductFilterKey.ProductType, label: "Loại hàng hóa", type: "select", options: types.map((t) => ({ value: t.id, label: t.name })) },
    { key: ProductFilterKey.ProductGroup, label: "Nhóm hàng hóa", type: "select", searchable: true, options: groups.map((g) => ({ value: g.id, label: `${g.productTypeName} › ${g.name}` })) },
    { key: ProductFilterKey.Unit, label: "Đơn vị tính", type: "select", options: units.map((u) => ({ value: u.id, label: u.name })) },
    { key: ProductFilterKey.Status, label: "Trạng thái", type: "select", options: PRODUCT_STATUS_OPTIONS },
  ], [types, groups, units]);
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
