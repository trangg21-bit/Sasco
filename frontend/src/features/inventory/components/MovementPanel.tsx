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
import {
  MOVEMENT_TYPE_MAP,
  MOVEMENT_TYPE_OPTIONS,
  MovementFilterKey,
} from "@/constants/inventory.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import { fmtNum } from "@/lib/format";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { cn } from "@/lib/utils";
import { inventoryService, toMovementListParams } from "@/services/inventory.service";
import type { InventoryMovement } from "@/types/inventory.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";

const key = keyOf<InventoryMovement>();
const loadSkus = skuOptionsLoader(SkuOptionsRoute.Inventory);

/** Lịch sử biến động tồn (chỉ thêm, dùng để truy vết và đối soát). */
export function MovementPanel({
  warehouses,
  warehouseId,
  refreshSignal = 0,
}: {
  warehouses: AssignedWarehouse[];
  warehouseId?: string;
  refreshSignal?: number;
}) {
  const [filters, setFilters] = useState<FilterValues>({});
  const table = useRef<CommonTableHandle<InventoryMovement>>(null);
  useEffect(() => {
    if (refreshSignal) table.current?.reloadCurrentPage();
  }, [refreshSignal]);
  const tableColumns = useMemo<TableColumn<InventoryMovement>[]>(
    () => [
      { key: key("createdAt"), title: "Thời gian", type: "datetime" },
      { key: key("warehouseName"), title: "Kho", hide: !!warehouseId },
      { key: key("skuCode"), title: "SKU", allowCopy: true },
      { key: key("skuName"), title: "Tên hàng", maxLength: 30 },
      { key: key("type"), title: "Loại", type: "status", statusMap: MOVEMENT_TYPE_MAP },
      {
        key: key("quantityChange"),
        title: "Thay đổi",
        align: "right",
        render: (m) => (
          <span
            className={cn(
              "num font-medium",
              m.quantityChange > 0 ? "text-success" : "text-destructive",
            )}
          >
            {m.quantityChange > 0 ? "+" : ""}
            {fmtNum(m.quantityChange)}
          </span>
        ),
      },
      { key: key("quantityAfter"), title: "Tồn sau", type: "number" },
      { key: key("refCode"), title: "Chứng từ", primary: true },
      { key: key("createdByName"), title: "Người thực hiện" },
      { key: key("note"), title: "Ghi chú", maxLength: 40 },
    ],
    [warehouseId],
  );
  const scopedFilters = useMemo(
    () => (warehouseId ? { ...filters, [MovementFilterKey.Warehouse]: warehouseId } : filters),
    [filters, warehouseId],
  );
  const fields = useMemo<FilterField[]>(
    () => [
      ...(warehouseId
        ? []
        : [
            {
              key: MovementFilterKey.Warehouse,
              label: "Kho",
              type: "select" as const,
              options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })),
            },
          ]),
      {
        key: MovementFilterKey.Type,
        label: "Loại",
        type: "select",
        options: MOVEMENT_TYPE_OPTIONS,
      },
      {
        key: MovementFilterKey.SkuId,
        label: "SKU",
        type: "select",
        loadOptions: loadSkus,
        className: "w-64",
      },
      { key: MovementFilterKey.Date, label: "Ngày", type: "dateRange" },
    ],
    [warehouses, warehouseId],
  );
  return (
    <Panel>
      <FilterBar filters={fields} onSearch={setFilters} />
      <CommonTable<InventoryMovement>
        ref={table}
        rowKey="id"
        columns={tableColumns}
        params={scopedFilters}
        minWidth={1100}
        fetcher={async (req) => {
          const page = await inventoryService.movements({
            ...toMovementListParams(scopedFilters),
            ...pageOf(req),
            sorting: req.sorting,
          });
          return { totalCount: page.total, items: page.items };
        }}
      />
    </Panel>
  );
}
