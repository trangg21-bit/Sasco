import { useCallback, useState, type ReactNode } from "react";
import { ArrowLeft, Boxes, ClipboardCheck, RefreshCw, ScanLine, TriangleAlert } from "lucide-react";
import { ComboSelect, FormDialog, SubHeader } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useAuth } from "@/components/app/AuthProvider";
import { Button } from "@/components/ui/button";
import { getErrorMessage, Permission } from "@/lib/admin-api";
import { useAuditDetail, useAuditMutation } from "@/hooks/inventory-audit.hooks";
import { inventoryAuditService } from "@/services/inventory-audit.service";
import {
  AUDIT_STATUS_MAP,
  AuditAction,
  AuditOpeningSource,
  AuditRead,
  AuditStatus,
} from "@/constants/inventory-audit.constants";
import type { AuditDetail } from "@/types/inventory-audit.types";

export function AuditSessionLayout({
  id,
  back,
  title,
  children,
  warehouseId,
  chooseSession,
}: {
  id: string;
  back: () => void;
  title: string;
  children: (detail: AuditDetail) => ReactNode;
  warehouseId: string | undefined;
  chooseSession: (id?: string) => void;
}) {
  const auth = useAuth();
  const query = useAuditDetail(id);
  const loadSessions = useCallback(
    async (q: string) => {
      const result = await inventoryAuditService.list({ q, warehouseId, page: 1, pageSize: 50 });
      return result.items.map((a) => ({
        value: a.id,
        label: `${a.code} · ${a.warehouseName} · ${a.shiftName}`,
      }));
    },
    [warehouseId],
  );
  const [cancelling, setCancelling] = useState(false);
  const mutation = useAuditMutation();
  if (query.isPending)
    return <p className="p-8 text-sm text-muted-foreground">Đang tải phiên kiểm kê…</p>;
  if (query.isError)
    return (
      <Panel>
        <div role="alert" className="space-y-3 p-5">
          <p>{getErrorMessage(query.error)}</p>
          <Button onClick={back}>Về danh sách</Button>
          <Button variant="outline" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      </Panel>
    );
  const detail = query.data;
  const a = detail.audit;
  const terminal = a.status === AuditStatus.Closed || a.status === AuditStatus.Cancelled;
  const status = AUDIT_STATUS_MAP[a.status];
  const expected = detail.lines.reduce((n, l) => n + l.expectedQuantity, 0);
  const actual =
    a.status === AuditStatus.Counting
      ? detail.reads.filter(
          (r) => r.runId === a.selectedRunId && r.classification === AuditRead.Valid,
        ).length
      : detail.lines.reduce((n, l) => n + (l.actualQuantity ?? 0), 0);
  return (
    <>
      <SubHeader
        title={title}
        description={`${a.code} · ${a.warehouseName} · ${a.areaName ?? "Toàn kho / cửa hàng"} · ${a.shiftName}`}
        actions={[
          { label: "Danh sách phiên", icon: <ArrowLeft />, variant: "outline", onClick: back },
          {
            label: "Làm mới",
            icon: <RefreshCw />,
            variant: "outline",
            onClick: () => void query.refetch(),
            disabled: () => query.isFetching,
          },
          ...(auth.can(Permission.AuditsWrite) && !terminal
            ? [
                {
                  label: "Hủy phiên",
                  variant: "outline" as const,
                  onClick: () => setCancelling(true),
                },
              ]
            : []),
        ]}
      >
        <StatusBadge status={status.label} tone={status.tone} />
      </SubHeader>
      <Panel className="mb-4">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <label htmlFor="audit-session-selector" className="text-sm font-medium">
            Phiên giao ca
          </label>
          <ComboSelect
            id="audit-session-selector"
            className="min-w-64 flex-1"
            value={id}
            clearable={false}
            searchable
            options={[{ value: id, label: `${a.code} · ${a.warehouseName} · ${a.shiftName}` }]}
            loadOptions={loadSessions}
            onChange={(value) => value && chooseSession(String(value))}
          />
        </div>
      </Panel>
      {a.openingSource === AuditOpeningSource.Initial && (
        <p className="mb-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Phiên khởi tạo: tồn đầu kỳ được chụp tại thời điểm tạo phiên. Các phiên sau kế thừa bàn
          giao và tính biến động trong ca.
        </p>
      )}
      <KpiRow>
        <KpiCard
          icon={Boxes}
          label="Tồn đầu ca"
          value={detail.lines.reduce((n, l) => n + l.openingQuantity, 0).toLocaleString("vi-VN")}
        />
        <KpiCard
          icon={ClipboardCheck}
          label="Tồn dự kiến"
          value={expected.toLocaleString("vi-VN")}
        />
        <KpiCard
          icon={ScanLine}
          label="Thực tế hợp lệ"
          value={a.selectedRunId ? actual.toLocaleString("vi-VN") : "Chưa quét"}
          tone="success"
        />
        <KpiCard
          icon={TriangleAlert}
          label="EPC chênh lệch / ngoại lệ"
          value={detail.differences
            .filter((d) => d.runId === a.selectedRunId)
            .length.toLocaleString("vi-VN")}
          tone="warning"
        />
      </KpiRow>
      {warehouseId && warehouseId !== a.warehouseId ? (
        <Panel>
          <p className="p-5 text-sm text-muted-foreground">
            Phiên đang chọn thuộc kho khác. Chọn lại phiên phù hợp với kho hiện tại.
          </p>
        </Panel>
      ) : (
        children(detail)
      )}

      <FormDialog
        open={cancelling}
        onOpenChange={setCancelling}
        saving={mutation.isPending}
        width="lg"
        config={{
          defaultColumns: 12,
          title: "Hủy phiên kiểm kê",
          description: "Giữ lại lịch sử phiên. Không được hủy phiên đã áp dụng điều chỉnh tồn.",
          submitLabel: "Hủy phiên",
          fields: [
            {
              key: "reason",
              label: "Lý do hủy",
              type: "textarea",
              required: true,
              validation: { maxLength: 500 },
            },
          ],
        }}
        onSubmit={(values) =>
          mutation.mutate({
            run: () =>
              inventoryAuditService.action(id, AuditAction.Cancel, { reason: values["reason"] }),
            message: "Đã hủy phiên kiểm kê",
            done: () => setCancelling(false),
          })
        }
      />
    </>
  );
}
