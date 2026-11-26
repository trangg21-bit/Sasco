import { useMemo } from "react";
import { FilterBar, type FilterField, type FilterValues } from "@/components/common";
import { RECEIPT_STATUS_OPTIONS, ReceiptFilterKey } from "@/constants/receipt.constants";
import type { AssignedWarehouse } from "@/types/warehouse.types";

/** Bộ lọc danh sách phiếu nhập. Tùy chọn kho do trang cha cấp. */
export function ReceiptFilter({ warehouses, onSearch, hideWarehouse = false }: {
  hideWarehouse?: boolean;
  warehouses: AssignedWarehouse[];
  onSearch: (values: FilterValues) => void;
}) {
  const filters = useMemo<FilterField[]>(() => [
    { key: ReceiptFilterKey.Query, label: "Tìm kiếm", type: "text", placeholder: "Mã phiếu, nhà cung cấp, số hóa đơn", className: "w-80" },
    { key: ReceiptFilterKey.Status, label: "Trạng thái", type: "select", options: RECEIPT_STATUS_OPTIONS },
    { key: ReceiptFilterKey.Warehouse, label: "Kho", type: "select", options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) },
    { key: ReceiptFilterKey.ReceiptDate, label: "Ngày chứng từ", type: "dateRange" },
  ].filter((f) => !hideWarehouse || f.key !== ReceiptFilterKey.Warehouse) as FilterField[], [warehouses, hideWarehouse]);
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
