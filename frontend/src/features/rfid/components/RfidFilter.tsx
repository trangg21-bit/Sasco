import { useMemo } from "react";
import { FilterBar, type FilterField, type FilterValues } from "@/components/common";
import type { LabelTemplate } from "@/types/label-template.types";
import { RFID_STATUS_OPTIONS, RfidFilterKey } from "@/constants/rfid.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import type { AssignedWarehouse } from "@/types/warehouse.types";

const loadSkus = skuOptionsLoader(SkuOptionsRoute.Rfid);

/** Bộ lọc danh sách RFID. Tùy chọn kho và mẫu tem do trang cha cấp. */
export function RfidFilter({ warehouses, templates, onSearch, hideWarehouse = false }: {
  hideWarehouse?: boolean;
  warehouses: AssignedWarehouse[];
  templates: LabelTemplate[];
  onSearch: (values: FilterValues) => void;
}) {
  const filters = useMemo<FilterField[]>(() => [
    { key: RfidFilterKey.Query, label: "Mã RFID", type: "text", placeholder: "Tìm theo mã RFID" },
    { key: RfidFilterKey.Status, label: "Trạng thái", type: "select", options: RFID_STATUS_OPTIONS },
    { key: RfidFilterKey.Sku, label: "SKU", type: "select", loadOptions: loadSkus },
    { key: RfidFilterKey.Warehouse, label: "Kho", type: "select", options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) },
    { key: RfidFilterKey.LabelTemplate, label: "Mẫu tem", type: "select", options: templates.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` })) },
  ].filter(f => !hideWarehouse || f.key !== RfidFilterKey.Warehouse) as FilterField[], [warehouses, templates, hideWarehouse]);
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
