import { useRef, useState } from "react";
import { CheckCircle2, Eye, PauseCircle, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { ConfirmDialog, SubHeader, type CommonTableHandle, type FilterValues, type RowAction, type ViewAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { useRecordNavigation } from "@/hooks/use-record-navigation";
import { Permission } from "@/lib/admin-api";
import { LabelTemplateDetail } from "./components/LabelTemplateDetail";
import { LabelTemplateFilter } from "./components/LabelTemplateFilter";
import { LabelTemplateFormDialog } from "./components/LabelTemplateFormDialog";
import { LabelTemplateTable } from "./components/LabelTemplateTable";
import { useDeleteLabelTemplate, useSetDefaultLabelTemplate, useSetLabelTemplateActive } from "@/hooks/label-template.hooks";
import type { LabelTemplate } from "@/types/label-template.types";

/** Màn hình Cấu hình tem: danh sách, xem, thêm mới, sửa, ngưng dùng, đặt mặc định, xóa. */
export function LabelTemplatePage() {
  const auth = useAuth();
  const canRead = auth.can(Permission.LabelsRead, Permission.LabelsWrite);
  const canWrite = auth.can(Permission.LabelsWrite);

  const table = useRef<CommonTableHandle<LabelTemplate>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [rows, setRows] = useState<LabelTemplate[]>([]);
  const [form, setForm] = useState<{ template: LabelTemplate | null } | null>(null);
  const [removing, setRemoving] = useState<LabelTemplate | null>(null);
  const detail = useRecordNavigation(rows);

  const refresh = () => table.current?.reloadCurrentPage();
  const setActive = useSetLabelTemplateActive(refresh);
  const setDefault = useSetDefaultLabelTemplate(refresh);
  const remove = useDeleteLabelTemplate(refresh);

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem mẫu tem.</p></Panel>;

  const rowActions: RowAction<LabelTemplate>[] = [
    { key: "view", label: "Xem chi tiết", icon: <Eye />, onClick: detail.open },
    ...(canWrite ? [
      { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, onClick: (t: LabelTemplate) => setForm({ template: t }) },
      { key: "default", label: "Đặt mặc định", icon: <Star />, hide: (t: LabelTemplate) => t.isDefault || !t.active, onClick: (t: LabelTemplate) => setDefault.mutate(t.id) },
      { key: "deactivate", label: "Ngưng dùng", icon: <PauseCircle />, hide: (t: LabelTemplate) => !t.active, onClick: (t: LabelTemplate) => setActive.mutate({ id: t.id, active: false }) },
      { key: "activate", label: "Kích hoạt", icon: <CheckCircle2 />, hide: (t: LabelTemplate) => t.active, onClick: (t: LabelTemplate) => setActive.mutate({ id: t.id, active: true }) },
      { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "destructive" as const, onClick: setRemoving },
    ] : []),
  ];

  const t = detail.active;
  const detailActions: ViewAction[] = canWrite && t ? [
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, variant: "outline", onClick: () => { setForm({ template: t }); detail.close(); } },
    { key: "default", label: "Đặt mặc định", icon: <Star />, variant: "outline", hide: () => t.isDefault || !t.active, onClick: () => setDefault.mutate(t.id) },
    { key: "toggle", label: t.active ? "Ngưng dùng" : "Kích hoạt", icon: t.active ? <PauseCircle /> : <CheckCircle2 />, onClick: () => setActive.mutate({ id: t.id, active: !t.active }) },
  ] : [];

  return (
    <>
      <SubHeader title="Cấu hình tem" description="Mẫu tem in cho thẻ RFID: kích thước và các thông tin hiển thị."
        actions={canWrite ? [{ label: "Thêm mẫu tem", icon: <Plus />, onClick: () => setForm({ template: null }) }] : []} />
      <Panel>
        <LabelTemplateFilter onSearch={setFilters} />
        <LabelTemplateTable tableRef={table} params={filters} actions={rowActions} onRowClick={detail.open} onLoaded={setRows} />
      </Panel>

      <LabelTemplateDetail template={t} onClose={detail.close} actions={detailActions} navigation={detail.navigation} />
      <LabelTemplateFormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} template={form?.template} onSaved={refresh} />
      <ConfirmDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} destructive confirmLabel="Xóa mẫu tem"
        title={`Xóa mẫu tem ${removing?.code ?? ""}?`}
        description="Mẫu sẽ bị xóa khỏi danh sách. Mẫu đang gắn cho RFID không xóa được, chỉ có thể ngưng dùng."
        onConfirm={() => removing && remove.mutate(removing.id)} />
    </>
  );
}
