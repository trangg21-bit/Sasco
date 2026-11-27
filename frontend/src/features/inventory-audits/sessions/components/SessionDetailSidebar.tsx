import { ArrowRight, Ban } from "lucide-react";
import { CommonTable, ViewSidebar, type ViewField } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { getErrorMessage, Permission } from "@/lib/admin-api";
import { useAuth } from "@/components/app/AuthProvider";
import { useAuditDetail } from "@/hooks/inventory-audit.hooks";
import {
  AUDIT_EVENT_LABEL,
  AUDIT_STATUS_MAP,
  AuditBasis,
  AuditStatus,
} from "@/constants/inventory-audit.constants";
import type { AuditLine } from "@/types/inventory-audit.types";

export function SessionDetailSidebar({
  sessionId,
  onClose,
  onOpenInventory,
  onCancel,
}: {
  sessionId: string | null;
  onClose: () => void;
  onOpenInventory: (id: string) => void;
  onCancel?: (session: { id: string; code: string }) => void;
}) {
  const auth = useAuth();
  const query = useAuditDetail(sessionId ?? "");
  const detail = query.data;
  const a = detail?.audit;
  const run = detail?.runs.find((item) => item.id === a?.selectedRunId);
  const sum = (key: keyof AuditLine) =>
    detail?.lines.reduce((total, row) => total + Number(row[key] ?? 0), 0) ?? 0;
  const status = a ? AUDIT_STATUS_MAP[a.status] : null;
  const fields: ViewField[] = [
    { key: "code", label: "Mã phiên" },
    { key: "status", label: "Trạng thái", type: "status", statusMap: AUDIT_STATUS_MAP },
    { key: "warehouseName", label: "Kho / cửa hàng" },
    { key: "areaName", label: "Khu vực", value: () => a?.areaName ?? "Toàn kho / cửa hàng" },
    { key: "businessDate", label: "Ngày nghiệp vụ", type: "date" },
    { key: "shiftName", label: "Ca làm việc" },
    { key: "giverName", label: "Người giao" },
    { key: "receiverName", label: "Người nhận" },
    { key: "startedAt", label: "Bắt đầu kỳ số liệu", type: "datetime" },
    { key: "openedAt", label: "Thực tế bắt đầu ca", type: "datetime" },
    { key: "cutoffAt", label: "Thời điểm chốt số liệu", type: "datetime" },
    { key: "createdAt", label: "Ngày tạo", type: "datetime" },
    { key: "snapshotAt", label: "Thời điểm chụp tồn", type: "datetime" },
    { key: "countedAt", label: "Xác nhận kiểm đếm", type: "datetime" },
    { key: "closedAt", label: "Hoàn tất giao ca", type: "datetime" },
    { key: "giverConfirmedAt", label: "Bên giao xác nhận", type: "datetime" },
    { key: "receiverConfirmedAt", label: "Bên nhận xác nhận", type: "datetime" },
    {
      key: "handoverBasis",
      label: "Chính sách bàn giao",
      options: [
        { value: AuditBasis.System, label: "Theo sổ hệ thống" },
        { value: AuditBasis.AdjustedActual, label: "Theo thực tế đã điều chỉnh" },
      ],
    },
    { key: "note", label: "Ghi chú", layout: { columns: 12 } },
    {
      key: "cancelledAt",
      label: "Thời điểm hủy",
      type: "datetime",
      hidden: () => a?.status !== AuditStatus.Cancelled,
    },
    { key: "cancelReason", label: "Lý do hủy", hidden: () => a?.status !== AuditStatus.Cancelled },
    { key: "totals", type: "title", label: "Tổng hợp hàng hóa", layout: { columns: 12 } },
    ...[
      { key: "openingQuantity", label: "Tồn đầu ca" },
      { key: "receiptQuantity", label: "Nhập trong ca" },
      { key: "returnQuantity", label: "Hàng trả lại" },
      { key: "soldQuantity", label: "Đã bán" },
      { key: "issueQuantity", label: "Xuất trong ca" },
      { key: "adjustmentQuantity", label: "Điều chỉnh trong ca" },
      { key: "expectedQuantity", label: "Tồn dự kiến" },
    ].map((field) => ({
      ...field,
      type: "number" as const,
      value: () => (a?.status === AuditStatus.Scheduled ? null : sum(field.key as keyof AuditLine)),
    })),
    {
      key: "actualQuantity",
      label: "Thực tế đã kiểm đếm",
      type: "number",
      value: () => (run?.finishedAt ? sum("actualQuantity") : null),
    },
    {
      key: "differenceQuantity",
      label: "Chênh lệch số lượng",
      type: "number",
      value: () => (run?.finishedAt ? sum("differenceQuantity") : null),
    },
    {
      key: "handoverQuantity",
      label: "Tồn đã bàn giao",
      type: "number",
      value: () => (a?.status === AuditStatus.Closed ? sum("handoverQuantity") : null),
    },
    { key: "skuCount", label: "Số SKU", type: "number", value: () => detail?.lines.length },
    {
      key: "exceptionCount",
      label: "EPC chênh lệch / ngoại lệ",
      type: "number",
      value: () =>
        a?.selectedRunId
          ? detail?.differences.filter((d) => d.runId === a.selectedRunId).length
          : null,
    },
    {
      key: "events",
      label: "Lịch sử thao tác",
      type: "template",
      layout: { columns: 12 },
      render: () => (
        <CommonTable
          data={detail?.events ?? []}
          rowKey="id"
          minHeight={0}
          columns={[
            { key: "eventType", title: "Thao tác", valueMap: AUDIT_EVENT_LABEL },
            { key: "createdAt", title: "Thời điểm", type: "datetime" },
            { key: "actorName", title: "Người thực hiện" },
          ]}
          emptyText="Chưa có lịch sử thao tác."
        />
      ),
    },
  ];
  return (
    <ViewSidebar
      open={!!sessionId}
      onOpenChange={(open) => !open && onClose()}
      config={{
        title: "Chi tiết phiên giao ca",
        subtitle: a?.code ?? "",
        data: a ? { ...a } : {},
        ...(status ? { badge: <StatusBadge status={status.label} tone={status.tone} /> } : {}),
        ...(query.isError
          ? {
              content: (
                <div role="alert" className="space-y-3">
                  <p>{getErrorMessage(query.error)}</p>
                  <Button variant="outline" onClick={() => void query.refetch()}>
                    Thử lại
                  </Button>
                </div>
              ),
            }
          : detail
            ? { fields }
            : {
                content: <p className="text-sm text-muted-foreground">Đang tải chi tiết phiên…</p>,
              }),
        actions:
          detail && sessionId
            ? [
                ...(onCancel &&
                a &&
                a.status !== AuditStatus.Closed &&
                a.status !== AuditStatus.Cancelled &&
                auth.can(Permission.AuditsWrite)
                  ? [
                      {
                        key: "cancel",
                        label: "Hủy phiên",
                        icon: <Ban />,
                        variant: "destructive" as const,
                        onClick: () => onCancel({ id: sessionId, code: a.code }),
                      },
                    ]
                  : []),
                {
                  key: "inventory",
                  label: "Mở kiểm kê & đối chiếu",
                  icon: <ArrowRight />,
                  onClick: () => onOpenInventory(sessionId),
                },
              ]
            : [],
      }}
    />
  );
}
