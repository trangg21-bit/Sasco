import { useMemo } from "react";
import { FilterBar, type FilterField, type FilterValues } from "@/components/common";
import type { LabelTemplate } from "@/types/label-template.types";
import { RFID_STATUS_OPTIONS } from "@/constants/rfid.constants";
import type { AssignedWarehouse } from "@/types/warehouse.types";

/** Bộ lọc danh sách RFID. Tùy chọn kho và mẫu tem do trang cha cấp. */
export function RfidFilter({ warehouses, templates, onSearch }: {
  warehouses: AssignedWarehouse[];
  templates: LabelTemplate[];
  onSearch: (values: FilterValues) => void;
}) {
  const filters = useMemo<FilterField[]>(() => [
    { key: "q", label: "Mã RFID", type: "text", placeholder: "Tìm theo mã RFID" },
    { key: "status", label: "Trạng thái", type: "select", options: RFID_STATUS_OPTIONS },
    { key: "warehouseId", label: "Kho", type: "select", options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) },
    { key: "labelTemplateId", label: "Mẫu tem", type: "select", options: templates.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` })) },
  ], [warehouses, templates]);
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
