import { SubHeader } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INVENTORY_TAB_LABEL, InventoryTab } from "@/constants/inventory.constants";
import { WarehouseRoute } from "@/constants/warehouse.constants";
import { useAssignedWarehouses } from "@/hooks/warehouse.hooks";
import { Permission } from "@/lib/admin-api";
import { BalancePanel } from "./components/BalancePanel";
import { MovementPanel } from "./components/MovementPanel";

/** Màn hình Cập nhật tồn kho: tồn hiện tại theo kho/SKU và lịch sử biến động (tồn tự cộng khi hoàn tất phiếu nhập). */
export function InventoryPage() {
  const auth = useAuth();
  const canRead = auth.can(Permission.InventoryRead);
  const warehouses = useAssignedWarehouses(WarehouseRoute.Inventory, canRead).data;

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem tồn kho.</p></Panel>;

  return (
    <>
      <SubHeader title="Cập nhật tồn kho" description="Tồn kho tự cập nhật khi phiếu nhập được hoàn tất; mỗi thay đổi đều được ghi lại để truy vết." />
      <Tabs defaultValue={InventoryTab.Balances}>
        <TabsList className="mb-4">
          {Object.values(InventoryTab).map((tab) => <TabsTrigger key={tab} value={tab}>{INVENTORY_TAB_LABEL[tab]}</TabsTrigger>)}
        </TabsList>
        <TabsContent value={InventoryTab.Balances}><BalancePanel warehouses={warehouses ?? []} /></TabsContent>
        <TabsContent value={InventoryTab.Movements}><MovementPanel warehouses={warehouses ?? []} /></TabsContent>
      </Tabs>
    </>
  );
}
