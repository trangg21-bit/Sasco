import { useState } from "react";
import { Check, Eye, FilePlus2, ShieldAlert, SlidersHorizontal, Video, X } from "lucide-react";
import { toast } from "sonner";
import {
  CommonTable,
  FilterBar,
  FormDialog,
  ViewSidebar,
  type FilterValues,
  type FormConfig,
  type FormValues,
} from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { useAuth } from "@/components/app/AuthProvider";
import { api, ApiRoute, Permission, RfidGateAlertView } from "@/lib/admin-api";
import { CameraPlaybackModal } from "@/features/cameras/components/CameraPlaybackModal";
import {
  AuditAction,
  AuditAdjustment,
  AuditDecision,
  AuditDialog,
  AuditDifferenceKind,
  AuditDifferenceStatus,
  AuditEvidence,
  AuditReason,
  AuditStatus,
  AUDIT_ADJUSTMENT_MAP,
  AUDIT_DIFFERENCE_MAP,
  AUDIT_KIND_LABEL,
  AUDIT_REASON_LABEL,
} from "@/constants/inventory-audit.constants";
import { useAuditMutation } from "@/hooks/inventory-audit.hooks";
import { inventoryAuditService } from "@/services/inventory-audit.service";
import type { AuditDetail, AuditDifference } from "@/types/inventory-audit.types";

export function AuditDifferencesPanel({ detail }: { detail: AuditDetail }) {
  const auth = useAuth();
  const mutation = useAuditMutation();
  const [filters, setFilters] = useState<FilterValues>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<
    typeof AuditDialog.Resolve | typeof AuditDialog.Evidence | typeof AuditDialog.Adjust | null
  >(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [evidenceAlert, setEvidenceAlert] = useState<RfidGateAlertView | null>(null);

  const handleLookupGateEvidence = async (epc: string) => {
    try {
      const alerts = await api<RfidGateAlertView[]>(`${ApiRoute.RfidGateEvidence}/${encodeURIComponent(epc)}`);
      if (alerts && alerts.length > 0) {
        setEvidenceAlert(alerts[0]);
      } else {
        toast.info(`Không tìm thấy cảnh báo cổng cho EPC ${epc} (Hàng chưa từng đi qua cổng hoặc tem ngoài).`);
      }
    } catch {
      toast.error(`Không thể tra cứu dữ liệu cảnh báo cổng cho EPC ${epc}.`);
    }
  };
  const a = detail.audit;
  const differences = detail.differences.filter((d) => d.runId === a.selectedRunId);
  const q = String(filters["q"] ?? "").toLocaleLowerCase();
  const skuName = (id: string | null) =>
    detail.lines.find((l) => l.skuId === id)?.productName ?? "—";
  const rows = differences.filter(
    (d) =>
      (!filters["status"] || d.status === filters["status"]) &&
      [d.epc, skuName(d.skuId)].some((v) => v.toLocaleLowerCase().includes(q)),
  );
  const selected = differences.find((d) => d.id === selectedId);
  const viewed = detail.differences.find((d) => d.id === viewId);
  const editable = a.status === AuditStatus.Reconciling && auth.can(Permission.AuditsWrite);
  const open = (d: AuditDifference, mode: NonNullable<typeof dialog>) => {
    setSelectedId(d.id);
    setDialog(mode);
  };
  const effectiveAdjustment = (id: string) =>
    detail.adjustments.some((x) => x.discrepancyId === id && x.status !== AuditAdjustment.Rejected);
  const config: FormConfig =
    dialog === AuditDialog.Resolve
      ? {
          title: "Xác nhận nguyên nhân chênh lệch",
          description: selected?.epc ?? "",
          submitLabel: "Lưu nguyên nhân",
          fields: [
            {
              key: "reasonCode",
              label: "Nguyên nhân",
              type: "select",
              required: true,
              defaultValue: selected?.reasonCode ?? undefined,
              options: Object.entries(AUDIT_REASON_LABEL).map(([value, label]) => ({
                value,
                label,
              })),
            },
            {
              key: "reasonNote",
              label: "Diễn giải",
              type: "textarea",
              defaultValue: selected?.reasonNote ?? "",
              validation: {
                maxLength: 1000,
                custom: (v, values) =>
                  values["reasonCode"] === AuditReason.Other && !String(v ?? "").trim()
                    ? "Cần mô tả nguyên nhân khác."
                    : null,
              },
            },
          ],
        }
      : dialog === AuditDialog.Evidence
        ? {
            title: "Bổ sung chứng cứ",
            description: selected?.epc ?? "",
            fields: [
              {
                key: "sourceType",
                label: "Loại chứng cứ",
                type: "select",
                required: true,
                defaultValue: AuditEvidence.GateAlert,
                options: [
                  { value: AuditEvidence.GateAlert, label: "Cảnh báo cổng" },
                  { value: AuditEvidence.Sale, label: "Giao dịch bán" },
                  { value: AuditEvidence.Receipt, label: "Phiếu nhập" },
                  { value: AuditEvidence.Note, label: "Ghi nhận kiểm tra" },
                ],
              },
              {
                key: "sourceSystem",
                label: "Hệ thống nguồn",
                type: "text",
                required: true,
                validation: { maxLength: 50 },
              },
              {
                key: "sourceId",
                label: "Mã cảnh báo / chứng từ",
                type: "text",
                required: true,
                validation: { maxLength: 100 },
              },
              { key: "occurredAt", label: "Thời điểm sự kiện", type: "datetime", required: true },
              {
                key: "note",
                label: "Kết quả tra cứu",
                type: "textarea",
                required: true,
                validation: { maxLength: 1000 },
              },
            ],
          }
        : {
            title: "Đề nghị điều chỉnh tồn",
            description: `${selected?.epc ?? ""} · Đề nghị cần được duyệt trước khi cập nhật tồn.`,
            fields: [
              {
                key: "reason",
                label: "Lý do điều chỉnh",
                type: "textarea",
                required: true,
                defaultValue:
                  selected?.reasonNote ||
                  (selected?.reasonCode ? AUDIT_REASON_LABEL[selected.reasonCode] : ""),
                validation: { maxLength: 1000 },
              },
            ],
          };
  const submit = (values: FormValues) => {
    if (!selected || !dialog) return;
    const action =
      dialog === AuditDialog.Resolve
        ? AuditAction.Resolve
        : dialog === AuditDialog.Evidence
          ? AuditAction.Evidence
          : AuditAction.Adjust;
    const payload = {
      ...values,
      discrepancyId: selected.id,
      ...(dialog === AuditDialog.Evidence
        ? { occurredAt: new Date(String(values["occurredAt"])).toISOString() }
        : {}),
    };
    mutation.mutate({
      run: () => inventoryAuditService.action(a.id, action, payload),
      message: "Đã lưu kết quả xử lý",
      done: () => setDialog(null),
    });
  };
  const adjustments = detail.adjustments.map((x) => ({
    ...x,
    epc: detail.differences.find((d) => d.id === x.discrepancyId)?.epc ?? "—",
  }));
  return (
    <>
      <Panel>
        <FilterBar
          filters={[
            { key: "q", type: "text", placeholder: "Tìm EPC hoặc tên hàng" },
            {
              key: "status",
              type: "select",
              placeholder: "Trạng thái xử lý",
              options: Object.entries(AUDIT_DIFFERENCE_MAP).map(([value, item]) => ({
                value,
                label: item.label,
              })),
            },
          ]}
          onSearch={setFilters}
        />
        <p className="border-b px-5 py-3 text-xs text-muted-foreground">
          Kiểm tra giao dịch, tra nhật ký cảnh báo và quét lại trước khi xác nhận nguyên nhân. Lưu
          nguyên nhân không tự điều chỉnh tồn.
        </p>
        <CommonTable
          data={rows}
          rowKey="id"
          minWidth={1100}
          minHeight={280}
          emptyText={
            a.selectedRunId
              ? "Không có chênh lệch phù hợp trong lượt quét hiện tại."
              : "Kết thúc lượt quét để xem kết quả đối chiếu."
          }
          columns={[
            { key: "epc", title: "EPC", primary: true, allowCopy: true },
            { key: "skuId", title: "Tên hàng", render: (d) => skuName(d.skuId) },
            { key: "kind", title: "Sai lệch", valueMap: AUDIT_KIND_LABEL },
            { key: "status", title: "Xử lý", type: "status", statusMap: AUDIT_DIFFERENCE_MAP },
            { key: "lastSeenAt", title: "Lần đọc cuối", type: "datetime" },
            { key: "reasonCode", title: "Nguyên nhân", valueMap: AUDIT_REASON_LABEL },
          ]}
          onRowClick={(d) => setViewId(d.id)}
          actions={[
            { label: "Xem chi tiết", icon: <Eye />, onClick: (d) => setViewId(d.id) },
            {
              label: "Tra cứu cảnh báo cổng & Video",
              icon: <Video />,
              hide: (d: AuditDifference) => d.kind !== AuditDifferenceKind.Missing,
              onClick: (d: AuditDifference) => handleLookupGateEvidence(d.epc),
            },
            ...(editable
              ? [
                  {
                    label: "Ghi nguyên nhân",
                    icon: <Check />,
                    onClick: (d: AuditDifference) => open(d, AuditDialog.Resolve),
                    disabled: (d: AuditDifference) => effectiveAdjustment(d.id),
                  },
                  {
                    label: "Bổ sung chứng cứ",
                    icon: <FilePlus2 />,
                    onClick: (d: AuditDifference) => open(d, AuditDialog.Evidence),
                  },
                  {
                    label: "Đề nghị điều chỉnh",
                    icon: <SlidersHorizontal />,
                    onClick: (d: AuditDifference) => open(d, AuditDialog.Adjust),
                    hide: (d: AuditDifference) =>
                      ![AuditDifferenceKind.Missing, AuditDifferenceKind.Unexpected].includes(
                        d.kind as
                          | typeof AuditDifferenceKind.Missing
                          | typeof AuditDifferenceKind.Unexpected,
                      ) ||
                      d.status !== AuditDifferenceStatus.Accepted ||
                      effectiveAdjustment(d.id),
                  },
                ]
              : []),
          ]}
        />
      </Panel>
      <Panel className="mt-4">
        <h3 className="border-b px-5 py-4 font-semibold">Đề nghị điều chỉnh tồn</h3>
        <CommonTable
          data={adjustments}
          rowKey="id"
          minHeight={0}
          minWidth={760}
          emptyText="Chưa có đề nghị điều chỉnh."
          columns={[
            { key: "epc", title: "EPC", primary: true },
            { key: "quantityChange", title: "Điều chỉnh", type: "number" },
            { key: "reason", title: "Lý do" },
            { key: "status", title: "Trạng thái", type: "status", statusMap: AUDIT_ADJUSTMENT_MAP },
            { key: "appliedAt", title: "Áp dụng lúc", type: "datetime" },
          ]}
          actions={
            auth.can(Permission.AuditsApprove) && a.status === AuditStatus.Reconciling
              ? [
                  {
                    label: "Duyệt & áp dụng",
                    icon: <Check />,
                    hide: (x) => x.status !== AuditAdjustment.Pending,
                    disabled: () => mutation.isPending,
                    onClick: (x) =>
                      mutation.mutate({
                        run: () =>
                          inventoryAuditService.action(a.id, AuditAction.Review, {
                            adjustmentId: x.id,
                            decision: AuditDecision.Approve,
                          }),
                        message: "Đã duyệt và cập nhật tồn",
                      }),
                  },
                  {
                    label: "Từ chối",
                    icon: <X />,
                    variant: "destructive",
                    hide: (x) => x.status !== AuditAdjustment.Pending,
                    disabled: () => mutation.isPending,
                    onClick: (x) =>
                      mutation.mutate({
                        run: () =>
                          inventoryAuditService.action(a.id, AuditAction.Review, {
                            adjustmentId: x.id,
                            decision: AuditDecision.Reject,
                          }),
                        message: "Đã từ chối đề nghị",
                      }),
                  },
                ]
              : []
          }
        />
      </Panel>
      <FormDialog
        open={!!dialog}
        onOpenChange={(value) => !value && setDialog(null)}
        width="lg"
        config={{ ...config, defaultColumns: 12 }}
        saving={mutation.isPending}
        onSubmit={submit}
      />
      <ViewSidebar
        open={!!viewed}
        onOpenChange={(value) => !value && setViewId(null)}
        width="xl"
        config={{
          title: viewed?.epc ?? "Chi tiết chênh lệch",
          data: viewed ? { ...viewed } : {},
          fields: [
            {
              key: "kind",
              label: "Loại sai lệch",
              options: Object.entries(AUDIT_KIND_LABEL).map(([value, label]) => ({ value, label })),
            },
            { key: "lastSeenAt", label: "Lần đọc cuối", type: "datetime" },
            { key: "lastSeenLocation", label: "Vị trí" },
            { key: "lastSeenDevice", label: "Thiết bị" },
            { key: "reasonNote", label: "Diễn giải", layout: { columns: 12 } },
            {
              key: "evidence",
              label: "Chứng cứ đã ghi nhận",
              type: "template",
              layout: { columns: 12 },
              render: () => (
                <CommonTable
                  data={detail.evidence.filter((e) => e.discrepancyId === viewed?.id)}
                  rowKey="id"
                  minHeight={0}
                  columns={[
                    { key: "sourceSystem", title: "Nguồn" },
                    { key: "sourceId", title: "Mã tham chiếu" },
                    { key: "occurredAt", title: "Thời điểm", type: "datetime" },
                    { key: "details.note", title: "Kết quả tra cứu" },
                  ]}
                  emptyText="Chưa có chứng cứ. Có thể tra nguồn POS/EAS rồi bổ sung tham chiếu."
                />
              ),
            },
          ],
        }}
      />
      <CameraPlaybackModal
        alert={evidenceAlert}
        open={!!evidenceAlert}
        onClose={() => setEvidenceAlert(null)}
      />
    </>
  );
}
