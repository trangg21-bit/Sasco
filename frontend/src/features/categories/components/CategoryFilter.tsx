import { useMemo } from "react";
import { FilterBar, type FilterField, type FilterValues } from "@/components/common";
import { CATEGORY_TEXT, CategoryFilterKey } from "@/constants/category.constants";
import { ACTIVE_OPTIONS } from "@/constants/status.constants";
import { CategoryKind, type CategoryOption } from "@/types/category.types";

/** Bộ lọc danh sách danh mục. Nhóm hàng hóa có thêm lọc theo loại (danh sách loại do trang cha cấp). */
export function CategoryFilter({ kind, typeOptions, onSearch }: { kind: CategoryKind; typeOptions: CategoryOption[]; onSearch: (values: FilterValues) => void }) {
  const filters = useMemo<FilterField[]>(() => [
    { key: CategoryFilterKey.Query, label: "Tìm kiếm", type: "text", placeholder: CATEGORY_TEXT[kind].searchPlaceholder, className: "w-80" },
    ...(kind === CategoryKind.ProductGroups
      ? [{ key: CategoryFilterKey.ProductType, label: "Loại hàng hóa", type: "select" as const, searchable: true, options: typeOptions.map((o) => ({ value: o.id, label: `${o.code} · ${o.name}` })) }]
      : []),
    { key: CategoryFilterKey.Active, label: "Trạng thái", type: "select", options: ACTIVE_OPTIONS },
  ], [kind, typeOptions]);
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
