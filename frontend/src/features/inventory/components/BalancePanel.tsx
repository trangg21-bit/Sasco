import { useEffect, useMemo, useRef, useState } from "react";
import {
  CommonTable,
  FilterBar,
  type CommonTableHandle,
  type FilterField,
  type FilterValues,
  type TableColumn,
} from "@/components/common";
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

/** Tồn hiện tại theo (kho, SKU), tự cập nhật khi hoàn tất phiếu nhập. */
export function BalancePanel({
  warehouses,
  warehouseId,
  refreshSignal = 0,
}: {
  warehouses: AssignedWarehouse[];
  warehouseId?: string;
  refreshSignal?: number;
}) {
  const [filters, setFilters] = useState<FilterValues>({});
  const table = useRef<CommonTableHandle<InventoryBalance>>(null);
  useEffect(() => {
    if (refreshSignal) table.current?.reloadCurrentPage();
  }, [refreshSignal]);
  const tableColumns = useMemo<TableColumn<InventoryBalance>[]>(
    () => [
      { key: key("warehouseName"), title: "Kho", hide: !!warehouseId },
      { key: key("skuCode"), title: "SKU", allowCopy: true },
      { key: key("skuName"), title: "Tên hàng", maxLength: 30 },
      { key: key("quantity"), title: "Tồn hiện tại", type: "number" },
      { key: key("lastMovementAt"), title: "Biến động gần nhất", type: "datetimesec" },
    ],
    [warehouseId],
  );
  const scopedFilters = useMemo(
    () => (warehouseId ? { ...filters, [BalanceFilterKey.Warehouse]: warehouseId } : filters),
    [filters, warehouseId],
  );
  const fields = useMemo<FilterField[]>(
    () => [
      ...(warehouseId
        ? []
        : [
            {
              key: BalanceFilterKey.Warehouse,
              label: "Kho",
              type: "select" as const,
              options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })),
            },
          ]),
      {
        key: BalanceFilterKey.SkuId,
        label: "SKU",
        type: "select",
        loadOptions: loadSkus,
        className: "w-64",
      },
    ],
    [warehouses, warehouseId],
  );
  return (
    <Panel>
      <FilterBar filters={fields} onSearch={setFilters} />
      <CommonTable<InventoryBalance>
        ref={table}
        rowKey={(b) => `${b.warehouseId}:${b.skuId}`}
        columns={tableColumns}
        params={scopedFilters}
        minWidth={760}
        fetcher={async (req) => {
          const page = await inventoryService.balances({
            ...toBalanceListParams(scopedFilters),
            ...pageOf(req),
            sorting: req.sorting,
          });
          return { totalCount: page.total, items: page.items };
        }}
      />
    </Panel>
  );
}
