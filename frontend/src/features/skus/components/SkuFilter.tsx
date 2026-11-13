import { useMemo } from "react";
import { FilterBar, type FilterField, type FilterValues } from "@/components/common";
import { SkuFilterKey } from "@/constants/sku.constants";
import { ACTIVE_OPTIONS } from "@/constants/status.constants";
import type { SkuProduct } from "@/types/sku.types";

/** Bộ lọc danh sách SKU. Danh sách sản phẩm do trang cha cấp. */
export function SkuFilter({ products, onSearch }: { products: SkuProduct[]; onSearch: (values: FilterValues) => void }) {
  const filters = useMemo<FilterField[]>(() => [
    { key: SkuFilterKey.Query, label: "Tìm kiếm", type: "text", placeholder: "Mã SKU, tên, mã vạch", className: "w-80" },
    { key: SkuFilterKey.Product, label: "Sản phẩm", type: "select", searchable: true, options: products.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })) },
    { key: SkuFilterKey.Active, label: "Trạng thái", type: "select", options: ACTIVE_OPTIONS },
  ], [products]);
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
