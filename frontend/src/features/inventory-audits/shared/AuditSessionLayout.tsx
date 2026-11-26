import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Boxes,
  ClipboardCheck,
  PackageMinus,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  TriangleAlert,
} from "lucide-react";
import { ComboSelect, ConfirmDialog, FormDialog, SubHeader } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useAuth } from "@/components/app/AuthProvider";
import { Button } from "@/components/ui/button";
import { getErrorMessage, Permission } from "@/lib/admin-api";
import { fmtVnd } from "@/lib/format";
import { useAuditDetail, useAuditMutation } from "@/hooks/inventory-audit.hooks";
import { inventoryAuditService } from "@/services/inventory-audit.service";
import {
  AUDIT_STATUS_MAP,
  AuditAction,
  AuditBucket,
  AuditDifferenceKind,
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
  hideSummary = false,
}: {
  id: string;
  back: () => void;
  title: string;
  children: (detail: AuditDetail | undefined) => ReactNode;
  warehouseId: string | undefined;
  chooseSession: (id?: string) => void;
  hideSummary?: boolean;
}) {
  const auth = useAuth();
  const query = useAuditDetail(id);
  const loadSessions = useCallback(
    async (q: string) => {
      const result = await inventoryAuditService.list({ q, warehouseId, page: 1, pageSize: 50 });
      const activeList: string[] = [
        AuditStatus.Working,
        AuditStatus.Counting,
        AuditStatus.Reconciling,
        AuditStatus.Counted,
      ];
      const sorted = [...result.items].sort((x, y) => {
        const xA = activeList.includes(x.status) ? 1 : 0;
        const yA = activeList.includes(y.status) ? 1 : 0;
        return yA - xA;
      });
      return sorted.map((item) => ({
        value: item.id,
        label: `${item.code} · ${item.warehouseName} · ${item.shiftName}${
          activeList.includes(item.status)
            ? " (Đang làm việc)"
            : item.status === AuditStatus.Closed
              ? " (Đã chốt)"
              : item.status === AuditStatus.Scheduled
                ? " (Đã lên lịch)"
                : ""
        }`,
      }));
    },
    [warehouseId],
  );
  const [cancelling, setCancelling] = useState(false);
  const [lifecycleOpen, setLifecycleOpen] = useState(false);
  const mutation = useAuditMutation();
  const detail = query.data;
  useEffect(() => {
    if (warehouseId && detail?.audit && warehouseId !== detail.audit.warehouseId) {
      void inventoryAuditService.list({ warehouseId, page: 1, pageSize: 50 }).then((res) => {
        const activeList: string[] = [
          AuditStatus.Working,
          AuditStatus.Counting,
          AuditStatus.Reconciling,
          AuditStatus.Counted,
        ];
        const active = res.items.find((s) => activeList.includes(s.status));
        chooseSession(active ? active.id : undefined);
      });
    }
  }, [warehouseId, detail?.audit, chooseSession]);
  if (query.isPending)
    return <p className="p-8 text-sm text-muted-foreground">Đang tải phiên kiểm kê…</p>;
  if (query.isError || !detail)
    return (
      <Panel>
        <div role="alert" className="space-y-3 p-5">
          <p>{query.isError ? getErrorMessage(query.error) : "Không tìm thấy phiên kiểm kê."}</p>
          <Button onClick={back}>Về danh sách</Button>
          <Button variant="outline" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      </Panel>
    );
  const a = detail.audit;
  const terminal = a.status === AuditStatus.Closed || a.status === AuditStatus.Cancelled;
  const status = AUDIT_STATUS_MAP[a.status];
  const scheduled = a.status === AuditStatus.Scheduled;
  const working = a.status === AuditStatus.Working;
  const lifecycleLabel = scheduled ? "Bắt đầu ca" : "Bắt đầu kiểm kê cuối ca";
  const wrongWarehouse = !!warehouseId && warehouseId !== a.warehouseId;
  const expected = detail.lines.reduce((n, l) => n + l.expectedQuantity, 0);
  const actual =
    a.status === AuditStatus.Counting
      ? detail.reads.filter(
          (r) => r.runId === a.selectedRunId && r.classification === AuditRead.Valid,
        ).length
      : detail.lines.reduce((n, l) => n + (l.actualQuantity ?? 0), 0);
  const currentRun = detail.runs.find((r) => r.id === a.selectedRunId);
  const isRunFinished = Boolean(currentRun?.finishedAt);
  const missingDifferences = detail.differences.filter(
    (d) => d.runId === a.selectedRunId && d.kind === AuditDifferenceKind.Missing,
  ).length;
  const missingCount = isRunFinished ? missingDifferences : Math.max(0, expected - actual);
  const missingValue = !a.selectedRunId
    ? scheduled || working
      ? "Chưa bắt đầu"
      : "Chưa quét"
    : missingCount.toLocaleString("vi-VN");
  const exceptionDifferences = detail.differences.filter(
    (d) => d.runId === a.selectedRunId && d.kind !== AuditDifferenceKind.Missing,
  ).length;
  const exceptionReads = detail.reads.filter(
    (r) =>
      r.runId === a.selectedRunId &&
      r.classification !== AuditRead.Valid &&
      r.classification !== AuditRead.Sold,
  ).length;
  const exceptionCount = isRunFinished ? exceptionDifferences : exceptionReads;
  const exceptionValue = a.selectedRunId ? exceptionCount.toLocaleString("vi-VN") : "0";
  const saleMovements = detail.movements.filter((m) => m.bucket === AuditBucket.Sale);
  const salesOrderCount =
    detail.salesSummary?.orderCount ??
    new Set(saleMovements.map((m) => m.documentCode || m.sourceId || m.id)).size;
  const salesItemCount =
    detail.salesSummary?.itemCount ??
    saleMovements.reduce((n, m) => n + Math.abs(m.quantityChange), 0);
  const salesRevenue = detail.salesSummary?.revenue ?? 0;
  const activeList: string[] = [
    AuditStatus.Working,
    AuditStatus.Counting,
    AuditStatus.Reconciling,
    AuditStatus.Counted,
  ];
  const sessionStatusSuffix = activeList.includes(a.status)
    ? " (Đang làm việc)"
    : a.status === AuditStatus.Closed
      ? " (Đã chốt)"
      : a.status === AuditStatus.Scheduled
        ? " (Đã lên lịch)"
        : "";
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
            options={[
              {
                value: id,
                label: `${a.code} · ${a.warehouseName} · ${a.shiftName}${sessionStatusSuffix}`,
              },
            ]}
            loadOptions={loadSessions}
            onChange={(value) => value && chooseSession(String(value))}
          />
        </div>
      </Panel>
      {(scheduled || working) && !wrongWarehouse && (
        <Panel className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="text-sm">
              <p className="font-medium">Ngày nghiệp vụ: {a.businessDate.slice(0, 10)}</p>
              <p className="text-muted-foreground">
                {scheduled
                  ? "Phiên đã lên lịch, chưa có tồn đầu ca. Bắt đầu ca để nhận bàn giao hoặc xác lập tồn khởi tạo."
                  : "Ca đang hoạt động: nhập/bán vẫn được ghi nhận. Số liệu dự kiến cập nhật khi làm mới; bắt đầu kiểm kê để chụp tồn và khóa biến động."}
              </p>
            </div>
            {auth.can(Permission.AuditsWrite) && (
              <Button disabled={mutation.isPending} onClick={() => setLifecycleOpen(true)}>
                {lifecycleLabel}
              </Button>
            )}
          </div>
        </Panel>
      )}
      {!hideSummary && (
      <KpiRow className="grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          size="sm"
          icon={Boxes}
          label="Tồn đầu ca"
          value={
            scheduled
              ? "Chưa bắt đầu"
              : detail.lines.reduce((n, l) => n + l.openingQuantity, 0).toLocaleString("vi-VN")
          }
        />
        <KpiCard
          size="sm"
          icon={ClipboardCheck}
          label="Tồn dự kiến"
          value={scheduled ? "Chưa bắt đầu" : expected.toLocaleString("vi-VN")}
        />
        <KpiCard
          size="sm"
          icon={ScanLine}
          label="Thực tế hợp lệ"
          value={a.selectedRunId ? actual.toLocaleString("vi-VN") : "Chưa quét"}
          tone="success"
        />
        <KpiCard
          size="sm"
          icon={PackageMinus}
          label="Số lượng thiếu"
          value={missingValue}
          tone="danger"
        />
        <KpiCard
          size="sm"
          icon={TriangleAlert}
          label="EPC chênh lệch / ngoại lệ"
          value={exceptionValue}
          tone="warning"
        />
        <KpiCard
          size="sm"
          icon={ShoppingBag}
          label="Đã bán trong ca"
          value={scheduled ? "Chưa bắt đầu" : fmtVnd(salesRevenue)}
          hint={
            scheduled
              ? undefined
              : `${salesOrderCount.toLocaleString("vi-VN")} đơn · ${salesItemCount.toLocaleString("vi-VN")} sản phẩm`
          }
          tone="brand"
        />
      </KpiRow>
      )}
      {warehouseId && warehouseId !== a.warehouseId ? (
        <Panel>
          <p className="p-5 text-sm text-muted-foreground">
            Phiên đang chọn thuộc kho khác. Chọn lại phiên phù hợp với kho hiện tại.
          </p>
        </Panel>
      ) : (
        children(scheduled ? undefined : detail)
      )}
      <ConfirmDialog
        open={lifecycleOpen}
        onOpenChange={setLifecycleOpen}
        title={lifecycleLabel}
        confirmLabel={lifecycleLabel}
        description={
          scheduled
            ? "Nhận tồn bàn giao của phiên trước cùng phạm vi. Phiên đầu tiên lấy tồn hiện tại. Ngày nghiệp vụ đã lên lịch được giữ nguyên."
            : "Đảm bảo đã ghi nhận đầy đủ nhập, bán và các biến động. Hệ thống sẽ chụp tồn và khóa thay đổi tồn của kho cho đến khi chốt hoặc hủy kiểm kê."
        }
        onConfirm={() =>
          mutation.mutate({
            run: () =>
              inventoryAuditService.action(
                id,
                scheduled ? AuditAction.StartShift : AuditAction.Snapshot,
                {},
              ),
            message: scheduled
              ? "Đã bắt đầu ca và nhận tồn đầu ca"
              : "Đã chụp tồn để kiểm kê cuối ca",
          })
        }
      />

      <FormDialog
        open={cancelling}
        onOpenChange={setCancelling}
        saving={mutation.isPending}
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
