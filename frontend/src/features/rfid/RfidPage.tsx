import { useRef, useState } from "react";
import { ArrowRightLeft, Eye, MapPin, Plus, Tag, X } from "lucide-react";
import { SubHeader, type CommonTableHandle, type FilterValues, type RowAction, type ViewAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { useActiveLabelTemplates } from "@/hooks/label-template.hooks";
import { useActiveRecord } from "@/hooks/use-active-record";
import { Permission } from "@/lib/admin-api";
import { AssignLabelDialog } from "./components/AssignLabelDialog";
import { AssignLocationDialog } from "./components/AssignLocationDialog";
import { ChangeStatusDialog } from "./components/ChangeStatusDialog";
import { GenerateRfidDialog } from "./components/GenerateRfidDialog";
import { RfidDetail } from "./components/RfidDetail";
import { RfidFilter } from "./components/RfidFilter";
import { RfidTable } from "./components/RfidTable";
import { RfidLookupDialog } from "./components/RfidLookupDialog";
import { RFID_TRANSITIONS } from "@/constants/rfid.constants";
import { useMyAreas, useMyWarehouses } from "@/hooks/rfid.hooks";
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
  const [generating, setGenerating] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [statusTag, setStatusTag] = useState<RfidTag | null>(null);
  const [assignTags, setAssignTags] = useState<RfidTag[] | null>(null);
  const [zoning, setZoning] = useState(false);
  const [locationTags, setLocationTags] = useState<RfidTag[] | null>(null);
  const detail = useActiveRecord(rows);

  const warehouses = useMyWarehouses(canRead).data ?? [];
  const areas = useMyAreas(canRead).data ?? [];
  const templates = useActiveLabelTemplates(canRead && auth.can(Permission.LabelsRead, Permission.LabelsWrite)).data ?? [];

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem RFID.</p></Panel>;

  const refresh = () => table.current?.reloadCurrentPage();
  const t = detail.active;

  const rowActions: RowAction<RfidTag>[] = [
    { key: "view", label: "Xem chi tiết", icon: <Eye />, onClick: detail.open },
    ...(canWrite ? [
      { key: "status", label: "Đổi trạng thái", icon: <ArrowRightLeft />, hide: (r: RfidTag) => !canChangeStatus(r), onClick: setStatusTag },
      { key: "label", label: "Gán mẫu tem", icon: <Tag />, hide: (r: RfidTag) => !canAssignLabel(r), onClick: (r: RfidTag) => setAssignTags([r]) },
      { key: "location", label: "Phân khu", icon: <MapPin />, hide: (r: RfidTag) => r.status !== RfidStatus.InStock, onClick: (r: RfidTag) => setLocationTags([r]) },
    ] : []),
  ];

  const detailActions: ViewAction[] = canWrite && t ? [
    { key: "label", label: "Gán mẫu tem", icon: <Tag />, variant: "outline", hide: () => !canAssignLabel(t), onClick: () => { setAssignTags([t]); detail.close(); } },
    { key: "location", label: "Phân khu", icon: <MapPin />, variant: "outline", hide: () => t.status !== RfidStatus.InStock, onClick: () => { setLocationTags([t]); detail.close(); } },
    { key: "status", label: "Đổi trạng thái", icon: <ArrowRightLeft />, hide: () => !canChangeStatus(t), onClick: () => { setStatusTag(t); detail.close(); } },
  ] : [];

  const assignable = selected.filter(canAssignLabel);

  return (
    <>
      <SubHeader title="Quản lý RFID" description="Tạo mã RFID cho SKU, theo dõi trạng thái và tra cứu sản phẩm qua RFID."
        actions={[
          { label: "Đọc / tra cứu RFID", icon: <Tag />, variant: "outline" as const, onClick: () => setLookupOpen(true) },
          ...(canWrite ? [
            { label: "Phân khu RFID", icon: <MapPin />, variant: "outline" as const, onClick: () => setZoning(true) },
            { label: "Tạo RFID", icon: <Plus />, onClick: () => setGenerating(true) },
          ] : []),
        ]} />
      <Panel>
        <RfidFilter warehouses={warehouses} templates={templates} onSearch={setFilters} />
        {canWrite && selected.length > 0 && (
          <div className="flex items-center gap-3 border-b border-border/70 bg-primary-soft px-5 py-2.5 text-sm">
            <span>Đã chọn <span className="num font-semibold">{selected.length}</span> RFID</span>
            <Button size="sm" variant="outline" disabled={assignable.length === 0} onClick={() => setAssignTags(assignable)}><Tag />Gán mẫu tem</Button>
            <Button size="sm" variant="outline" disabled={assignable.length === 0} onClick={() => setLocationTags(assignable)}><MapPin />Phân khu</Button>
            <Button size="sm" variant="ghost" onClick={() => table.current?.clearSelection()}><X />Bỏ chọn</Button>
          </div>
        )}
        <RfidTable tableRef={table} params={filters} selectable={canWrite} actions={rowActions} onRowClick={detail.open}
          onSelectionChange={setSelected} onLoaded={(r) => { setRows(r); setSelected([]); }} />
      </Panel>

      <RfidDetail tag={t} onClose={detail.close} actions={detailActions} />
      <RfidLookupDialog open={lookupOpen} onOpenChange={setLookupOpen} />
      <GenerateRfidDialog open={generating} onOpenChange={setGenerating} templates={templates} onDone={refresh} />
      <ChangeStatusDialog tag={statusTag} onClose={() => setStatusTag(null)} warehouses={warehouses} onDone={refresh} />
      <AssignLabelDialog tags={assignTags} onClose={() => setAssignTags(null)} templates={templates} onDone={() => { table.current?.clearSelection(); refresh(); }} />
      <AssignLocationDialog open={zoning} tags={locationTags} onClose={() => { setZoning(false); setLocationTags(null); }} warehouses={warehouses} areas={areas} onDone={() => { table.current?.clearSelection(); refresh(); }} />
    </>
  );
}
