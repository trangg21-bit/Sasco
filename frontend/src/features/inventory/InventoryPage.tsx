import { SubHeader } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { Panel } from "@/components/app/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INVENTORY_TAB_LABEL, InventoryTab } from "@/constants/inventory.constants";
import { WarehouseRoute, WorkspaceScope } from "@/constants/warehouse.constants";
import { useAssignedWarehouses } from "@/hooks/warehouse.hooks";
import { Permission } from "@/lib/admin-api";
import { BalancePanel } from "./components/BalancePanel";
import { MovementPanel } from "./components/MovementPanel";

/** Theo dõi tồn hiện tại theo kho/SKU và lịch sử biến động. */
export function InventoryPage() {
  const auth = useAuth();
  const { warehouse } = useWorkspace();
  const isScoped = warehouse !== WorkspaceScope.Unselected;
  const canRead = auth.can(Permission.InventoryRead);
  const warehouseList = useAssignedWarehouses(WarehouseRoute.Inventory, canRead).data ?? [];
  const warehouses = warehouseList.filter((w) => !isScoped || w.id === warehouse);
  const scopedProp = isScoped ? { warehouseId: warehouse } : {};

  if (!canRead)
    return (
      <Panel>
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">
          Bạn chưa được cấp quyền xem tồn kho.
        </p>
      </Panel>
    );

  return (
    <>
      <SubHeader
        title="Theo dõi tồn kho"
        description="Tra cứu tồn hiện tại và lịch sử biến động hàng hóa tại từng kho/cửa hàng."
      />
      <Tabs defaultValue={InventoryTab.Balances}>
        <TabsList className="mb-4">
          {Object.values(InventoryTab).map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {INVENTORY_TAB_LABEL[tab]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={InventoryTab.Balances}>
          <BalancePanel warehouses={warehouses} {...scopedProp} />
        </TabsContent>
        <TabsContent value={InventoryTab.Movements}>
          <MovementPanel warehouses={warehouses} {...scopedProp} />
        </TabsContent>
      </Tabs>
    </>
  );
}
