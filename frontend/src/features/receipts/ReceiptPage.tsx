import { useRef, useState } from "react";
import { CheckCircle2, Eye, FileSpreadsheet, Pencil, Plus, MapPin, Trash2, Undo2, XCircle } from "lucide-react";
import { ConfirmDialog, SubHeader, type CommonTableHandle, type FilterValues, type RowAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { Panel } from "@/components/app/PageHeader";
import { WarehouseRoute, WorkspaceScope } from "@/constants/warehouse.constants";
import { useDeleteReceipt, useExportReceipts } from "@/hooks/receipt.hooks";
import { useActiveRecord } from "@/hooks/use-active-record";
import { useAssignedWarehouses } from "@/hooks/warehouse.hooks";
import { useMyAreas } from "@/hooks/rfid.hooks";
import { useWarehouseRealtime } from "@/hooks/use-warehouse-realtime";
import { RealtimeTopic } from "@/constants/realtime.constants";
import { useQueryClient } from "@tanstack/react-query";
import { ReceiptQueryKey } from "@/constants/receipt.constants";
import { AssignLocationDialog } from "@/features/rfid/components/AssignLocationDialog";
import { LocationAction } from "@/features/rfid/location-workflow";
import { Permission, WarehouseType } from "@/lib/admin-api";
import { toReceiptListParams } from "@/services/receipt.service";
import { ReceiptStatus, type Receipt } from "@/types/receipt.types";
import { CancelReceiptDialog } from "./components/CancelReceiptDialog";
import { ReceiveReceiptDialog } from "./components/ReceiveReceiptDialog";
import { ReceiptDetail } from "./components/ReceiptDetail";
import { ReceiptFilter } from "./components/ReceiptFilter";
import { ReceiptFormDialog, type ReceiptFormMode } from "./components/ReceiptFormDialog";
import { ReceiptTable } from "./components/ReceiptTable";

const isDraft = (r: Receipt) => r.status === ReceiptStatus.Draft;

/** Màn hình Quản lý phiếu nhập: danh sách + lọc, xem chi tiết, tạo / sửa, hoàn tất (nhập kho), hủy, xóa, xuất Excel. */
export function ReceiptPage() {
  const auth = useAuth();
  const { warehouse } = useWorkspace();
  const isScoped = warehouse !== WorkspaceScope.Unselected;
  const canRead = auth.can(Permission.ReceiptsRead, Permission.ReceiptsWrite);
  const canWrite = auth.can(Permission.ReceiptsWrite);
  const canLocate = auth.can(Permission.RfidRead, Permission.RfidWrite) && auth.can(Permission.RfidWrite);
  const canReverse = auth.can(Permission.ReceiptsReverse);

  const table = useRef<CommonTableHandle<Receipt>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [rows, setRows] = useState<Receipt[]>([]);
  const [formMode, setFormMode] = useState<ReceiptFormMode | null>(null);
  const [completing, setCompleting] = useState<Receipt | null>(null);
  const [cancelling, setCancelling] = useState<Receipt | null>(null);
  const [shelving, setShelving] = useState<Receipt | null>(null);
  const areaOptions = useMyAreas(canLocate);
  const [deleting, setDeleting] = useState<Receipt | null>(null);
  const detail = useActiveRecord(rows);
  const warehouseOptions = useAssignedWarehouses(WarehouseRoute.Receipts, canRead);
  const assignedLocations = warehouseOptions.data ?? [];
  const receivingWarehouses = assignedLocations.filter((w) => w.type === WarehouseType.Warehouse);
  const queryClient = useQueryClient();

  const refresh = () => table.current?.reloadCurrentPage();
  useWarehouseRealtime(assignedLocations.map((item) => item.id), [RealtimeTopic.Receipt], (event) => {
    if (event.topic !== RealtimeTopic.Receipt) return;
    refresh();
    void queryClient.invalidateQueries({ queryKey: [ReceiptQueryKey.Detail] });
    void queryClient.invalidateQueries({ queryKey: [ReceiptQueryKey.Reads] });
  }, () => {
    refresh();
    void queryClient.invalidateQueries({ queryKey: [ReceiptQueryKey.Detail] });
    void queryClient.invalidateQueries({ queryKey: [ReceiptQueryKey.Reads] });
  });
  const remove = useDeleteReceipt(refresh);
  const exportList = useExportReceipts();

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem phiếu nhập.</p></Panel>;

  const rowActions: RowAction<Receipt>[] = [
    { key: "view", label: "Xem chi tiết", icon: <Eye />, onClick: detail.open },
    ...(canWrite ? [
      { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, hide: (r: Receipt) => !isDraft(r), onClick: (r: Receipt) => setFormMode({ kind: "edit", id: r.id }) },
      { key: "complete", label: "Quét nhận hàng", icon: <CheckCircle2 />, hide: (r: Receipt) => !isDraft(r), onClick: setCompleting },
      { key: "cancel", label: "Hủy phiếu", icon: <XCircle />, hide: (r: Receipt) => !isDraft(r), onClick: setCancelling },
      { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "destructive" as const, hide: (r: Receipt) => !isDraft(r), onClick: setDeleting },
    ] : []),
    ...(canLocate ? [{ key: LocationAction.Shelf, label: "Đưa hàng lên kệ", icon: <MapPin />, hide: (r: Receipt) => r.status !== ReceiptStatus.Completed, onClick: setShelving }] : []),
    ...(canReverse ? [
      { key: "reverse", label: "Hủy phiếu", icon: <Undo2 />, variant: "destructive" as const, hide: (r: Receipt) => r.status !== ReceiptStatus.Completed, onClick: setCancelling },
    ] : []),
  ];

  return (
    <>
      <SubHeader title="Quản lý phiếu nhập" description="Ghi nhận hàng nhập kho. Hoàn tất phiếu để cộng tồn kho."
        actions={[
          { label: "Xuất Excel", icon: <FileSpreadsheet />, variant: "outline", disabled: () => exportList.isPending, onClick: () => exportList.mutate(toReceiptListParams(filters)) },
          ...(canWrite ? [{ label: "Tạo phiếu nhập", icon: <Plus />, onClick: () => setFormMode({ kind: "create" }) }] : []),
        ]} />
      <Panel>
        <ReceiptFilter warehouses={receivingWarehouses} onSearch={setFilters} />
        <ReceiptTable tableRef={table} params={filters} actions={rowActions} onRowClick={detail.open} onLoaded={setRows} />
      </Panel>

      <ReceiptDetail
        receiptId={detail.active?.id ?? null}
        onClose={detail.close}
        canWrite={canWrite}
        onEdit={(r) => { setFormMode({ kind: "edit", id: r.id }); detail.close(); }}
        onComplete={(r) => { setCompleting(r); detail.close(); }}
        onDelete={(r) => { setDeleting(r); detail.close(); }}
      />
      <ReceiptFormDialog
        mode={warehouseOptions.isPending ? null : formMode}
        onClose={() => setFormMode(null)}
        warehouses={receivingWarehouses}
        {...(isScoped ? { defaultWarehouseId: warehouse } : {})}
        onDone={refresh}
        onReceive={setCompleting}
      />
      <CancelReceiptDialog receipt={cancelling} onClose={() => setCancelling(null)} onDone={refresh} />
      <AssignLocationDialog
        optionsLoading={warehouseOptions.isPending || areaOptions.isPending}
        optionsError={warehouseOptions.error ?? areaOptions.error}
        open={!!shelving}
        receipt={shelving}
        warehouses={assignedLocations}
        areas={areaOptions.data ?? []}
        {...(isScoped ? { defaultWarehouseId: warehouse } : {})}
        onClose={() => setShelving(null)}
        onDone={refresh}
      />
      <ReceiveReceiptDialog id={completing?.id ?? null} onClose={() => setCompleting(null)} onDone={refresh} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive confirmLabel="Xóa phiếu"
        title={`Xóa phiếu ${deleting?.code}?`} description="Phiếu nháp sẽ bị xóa khỏi danh sách."
        onConfirm={() => remove.mutate(deleting!.id)} />
    </>
  );
}
