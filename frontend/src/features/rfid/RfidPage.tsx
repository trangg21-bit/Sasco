import { useRef, useState } from "react";
import { ArrowRightLeft, Eye, MapPin, Pencil, Plus, Printer, Tag, Trash2, X } from "lucide-react";
import { ConfirmDialog, SubHeader, type CommonTableHandle, type FilterValues, type RowAction, type ViewAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { useActiveLabelTemplates } from "@/hooks/label-template.hooks";
import { useActiveRecord } from "@/hooks/use-active-record";
import { Permission } from "@/lib/admin-api";
import { AssignLabelDialog } from "./components/AssignLabelDialog";
import { AssignLocationDialog } from "./components/AssignLocationDialog";
import { ChangeStatusDialog } from "./components/ChangeStatusDialog";
import { EditRfidDialog } from "./components/EditRfidDialog";
import { GenerateRfidDialog } from "./components/GenerateRfidDialog";
import { PrintLabelsDialog, type PrintSkuTarget } from "./components/PrintLabelsDialog";
import { RfidDetail } from "./components/RfidDetail";
import { RfidFilter } from "./components/RfidFilter";
import { RfidTable } from "./components/RfidTable";
import { RFID_TRANSITIONS } from "@/constants/rfid.constants";
import { useDeleteBatchRfid, useDeleteRfid, useMyAreas, useMyWarehouses } from "@/hooks/rfid.hooks";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";

const canChangeStatus = (t: RfidTag) => RFID_TRANSITIONS[t.status].length > 0;
const canAssignLabel = (t: RfidTag) => t.status !== RfidStatus.Void;

/** Màn hình Quản lý RFID: danh sách + lọc, xem chi tiết, tạo mới, đổi trạng thái, gán mẫu tem, tra cứu, phân khu. */
export function RfidPage() {
  const auth = useAuth();
  const canRead = auth.can(Permission.RfidRead, Permission.RfidWrite);
  const canWrite = auth.can(Permission.RfidWrite);

  const table = useRef<CommonTableHandle<RfidTag>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [rows, setRows] = useState<RfidTag[]>([]);
  const [selected, setSelected] = useState<RfidTag[]>([]);
  const [creating, setCreating] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [printSku, setPrintSku] = useState<PrintSkuTarget | null>(null);
  const [editingTag, setEditingTag] = useState<RfidTag | null>(null);
  const [deletingTag, setDeletingTag] = useState<RfidTag | null>(null);
  const [deletingBatch, setDeletingBatch] = useState(false);
  const [statusTag, setStatusTag] = useState<RfidTag | null>(null);
  const [assignTags, setAssignTags] = useState<RfidTag[] | null>(null);
  const [zoning, setZoning] = useState(false);
  const [locationTags, setLocationTags] = useState<RfidTag[] | null>(null);
  const detail = useActiveRecord(rows);

  const warehouseOptions = useMyWarehouses(canRead);
  const areaOptions = useMyAreas(canRead);
  const warehouses = warehouseOptions.data ?? [];
  const areas = areaOptions.data ?? [];
  const templates = useActiveLabelTemplates(canRead && auth.can(Permission.LabelsRead, Permission.LabelsWrite)).data ?? [];

  const deleteRfid = useDeleteRfid(() => {
    setDeletingTag(null);
    refresh();
  });
  const deleteBatchRfid = useDeleteBatchRfid(() => {
    setDeletingBatch(false);
    table.current?.clearSelection();
    refresh();
  });

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem RFID.</p></Panel>;

  const refresh = () => table.current?.reloadCurrentPage();
  const t = detail.active;

  const rowActions: RowAction<RfidTag>[] = [
    { key: "view", label: "Xem chi tiết", icon: <Eye />, onClick: detail.open },
    ...(canWrite ? [
      {
        key: "print",
        label: "In tem",
        icon: <Printer />,
        onClick: (r: RfidTag) => {
          setPrintSku({
            id: r.skuId,
            code: r.skuCode,
            name: r.productName || r.skuName,
            templateId: r.labelTemplateId,
          });
          setGenerating(true);
        },
      },
      { key: "edit", label: "Sửa", icon: <Pencil />, onClick: setEditingTag },
      { key: "status", label: "Đổi trạng thái", icon: <ArrowRightLeft />, hide: (r: RfidTag) => !canChangeStatus(r), onClick: setStatusTag },
      { key: "label", label: "Gán mẫu tem", icon: <Tag />, hide: (r: RfidTag) => !canAssignLabel(r), onClick: (r: RfidTag) => setAssignTags([r]) },
      { key: "location", label: "Phân khu", icon: <MapPin />, hide: (r: RfidTag) => r.status !== RfidStatus.InStock, onClick: (r: RfidTag) => setLocationTags([r]) },
      { key: "delete", label: "Xóa", icon: <Trash2 />, onClick: setDeletingTag },
    ] : []),
  ];

  const detailActions: ViewAction[] = canWrite && t ? [
    {
      key: "print",
      label: "In tem",
      icon: <Printer />,
      variant: "outline",
      onClick: () => {
        setPrintSku({
          id: t.skuId,
          code: t.skuCode,
          name: t.productName || t.skuName,
          templateId: t.labelTemplateId,
        });
        detail.close();
        setGenerating(true);
      },
    },
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, variant: "outline", onClick: () => { setEditingTag(t); detail.close(); } },
    { key: "label", label: "Gán mẫu tem", icon: <Tag />, variant: "outline", hide: () => !canAssignLabel(t), onClick: () => { setAssignTags([t]); detail.close(); } },
    { key: "location", label: "Phân khu", icon: <MapPin />, variant: "outline", hide: () => t.status !== RfidStatus.InStock, onClick: () => { setLocationTags([t]); detail.close(); } },
    { key: "status", label: "Đổi trạng thái", icon: <ArrowRightLeft />, hide: () => !canChangeStatus(t), onClick: () => { setStatusTag(t); detail.close(); } },
    { key: "delete", label: "Xóa thẻ", icon: <Trash2 />, onClick: () => { setDeletingTag(t); detail.close(); } },
  ] : [];

  const assignable = selected.filter(canAssignLabel);
  const locatable = selected.filter(tag => tag.status === RfidStatus.InStock);

  return (
    <>
      <SubHeader title="Quản lý RFID" description="In tem, gán EPC cho từng sản phẩm và theo dõi trạng thái RFID."
        actions={[
          ...(canWrite ? [
            { label: "Phân khu RFID", icon: <MapPin />, variant: "outline" as const, onClick: () => setZoning(true) },
            { label: "Tạo mới", icon: <Plus />, onClick: () => setCreating(true) },
          ] : []),
        ]} />
      <Panel>
        <RfidFilter warehouses={warehouses} templates={templates} onSearch={setFilters} />
        {canWrite && selected.length > 0 && (
          <div className="flex items-center gap-3 border-b border-border/70 bg-primary-soft px-5 py-2.5 text-sm">
            <span>Đã chọn <span className="num font-semibold">{selected.length}</span> RFID</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const first = selected[0];
                setPrintSku({
                  id: first.skuId,
                  code: first.skuCode,
                  name: first.productName || first.skuName,
                  templateId: first.labelTemplateId,
                });
                setGenerating(true);
              }}
            >
              <Printer />
              In tem ({selected.length})
            </Button>
            <Button size="sm" variant="outline" disabled={assignable.length === 0} onClick={() => setAssignTags(assignable)}><Tag />Gán mẫu tem</Button>
            <Button size="sm" variant="outline" disabled={locatable.length === 0} onClick={() => setLocationTags(locatable)}><MapPin />Phân khu ({locatable.length})</Button>
            <Button size="sm" variant="destructive" disabled={deleteBatchRfid.isPending} onClick={() => setDeletingBatch(true)}><Trash2 />Xóa ({selected.length})</Button>
            <Button size="sm" variant="ghost" onClick={() => table.current?.clearSelection()}><X />Bỏ chọn</Button>
          </div>
        )}
        <RfidTable tableRef={table} params={filters} selectable={canWrite} actions={rowActions} onRowClick={detail.open}
          onSelectionChange={setSelected} onLoaded={(r) => { setRows(r); setSelected([]); }} />
      </Panel>

      <RfidDetail tag={t} onClose={detail.close} actions={detailActions} />
      <GenerateRfidDialog open={creating} onOpenChange={setCreating} templates={templates} onDone={refresh} />
      <PrintLabelsDialog open={generating} onOpenChange={(open) => { setGenerating(open); if (!open) setPrintSku(null); }} templates={templates} onDone={refresh} targetSku={printSku} />
      <EditRfidDialog tag={editingTag} onClose={() => setEditingTag(null)} templates={templates} warehouses={warehouses} onDone={refresh} />
      <ChangeStatusDialog tag={statusTag} onClose={() => setStatusTag(null)} warehouses={warehouses} onDone={refresh} />
      <AssignLabelDialog tags={assignTags} onClose={() => setAssignTags(null)} templates={templates} onDone={() => { table.current?.clearSelection(); refresh(); }} />
      <AssignLocationDialog optionsLoading={warehouseOptions.isPending || areaOptions.isPending} optionsError={warehouseOptions.error ?? areaOptions.error} open={zoning} tags={locationTags} onClose={() => { setZoning(false); setLocationTags(null); }} warehouses={warehouses} areas={areas} onDone={() => { table.current?.clearSelection(); refresh(); }} />
      <ConfirmDialog
        open={!!deletingTag}
        onOpenChange={(o) => !o && setDeletingTag(null)}
        destructive
        confirmLabel="Xóa thẻ"
        title={`Xóa thẻ RFID ${deletingTag?.epc}?`}
        description="Thẻ RFID này và toàn bộ dữ liệu liên quan sẽ bị xóa khỏi hệ thống. Thao tác này không thể hoàn tác."
        onConfirm={() => deleteRfid.mutate(deletingTag!.id)}
      />
      <ConfirmDialog
        open={deletingBatch}
        onOpenChange={setDeletingBatch}
        destructive
        confirmLabel={`Xóa ${selected.length} thẻ`}
        title={`Xóa ${selected.length} thẻ RFID đã chọn?`}
        description={`Bạn có chắc chắn muốn xóa ${selected.length} thẻ RFID đã chọn khỏi hệ thống? Thao tác này không thể hoàn tác.`}
        onConfirm={() => deleteBatchRfid.mutate(selected.map((s) => s.id))}
      />
    </>
  );
}
