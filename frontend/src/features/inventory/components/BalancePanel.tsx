import { useState } from "react";
import { CommonTable, FilterBar, type FilterField, type FilterValues, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { BalanceFilterKey } from "@/constants/inventory.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { inventoryService, toBalanceListParams } from "@/services/inventory.service";
import type { InventoryBalance } from "@/types/inventory.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";

const key = keyOf<InventoryBalance>();
const loadSkus = skuOptionsLoader(SkuOptionsRoute.Inventory);

const columns: TableColumn<InventoryBalance>[] = [
  { key: key("warehouseName"), title: "Kho" },
  { key: key("skuCode"), title: "SKU", allowCopy: true },
  { key: key("skuName"), title: "Tên hàng", maxLength: 30 },
  { key: key("quantity"), title: "Tồn hiện tại", type: "number" },
  { key: key("lastMovementAt"), title: "Biến động gần nhất", type: "datetime" },
];

/** Tồn hiện tại theo (kho, SKU), tự cập nhật khi hoàn tất phiếu nhập. */
export function BalancePanel({ warehouses }: { warehouses: AssignedWarehouse[] }) {
  const [filters, setFilters] = useState<FilterValues>({});
  const fields: FilterField[] = [
    { key: BalanceFilterKey.Warehouse, label: "Kho", type: "select", options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) },
    { key: BalanceFilterKey.SkuId, label: "SKU", type: "select", loadOptions: loadSkus, className: "w-64" },
    { key: BalanceFilterKey.InStock, label: "Chỉ hiện còn tồn", type: "checkbox" },
  ];
  return (
    <Panel>
      <FilterBar filters={fields} onSearch={setFilters} />
      <CommonTable<InventoryBalance>
        rowKey={(b) => `${b.warehouseId}:${b.skuId}`}
        columns={columns}
        params={filters}
        minWidth={760}
        fetcher={async (req) => {
          const page = await inventoryService.balances({ ...toBalanceListParams(filters), ...pageOf(req), sorting: req.sorting });
          return { totalCount: page.total, items: page.items };
        }}
      />
    </Panel>
  );
}
