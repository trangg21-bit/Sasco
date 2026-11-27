import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Ban, ClipboardCheck, Eye, LockKeyhole, Plus } from "lucide-react";
import {
  CommonTable,
  FilterBar,
  FormDialog,
  SubHeader,
  type CommonTableHandle,
  type FilterValues,
} from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { useAuth } from "@/components/app/AuthProvider";
import { AppRoute, FilterValue, Permission } from "@/lib/admin-api";
import { pageOf } from "@/lib/paged";
import { useAuditMutation } from "@/hooks/inventory-audit.hooks";
import { useWarehouseRealtime } from "@/hooks/use-warehouse-realtime";
import { RealtimeTopic } from "@/constants/realtime.constants";
import { inventoryAuditService } from "@/services/inventory-audit.service";
import {
  AUDIT_SCREENS,
  AUDIT_STATUS_MAP,
  AuditAction,
  AuditDialog,
  AuditStatus,
  AuditTab,
} from "@/constants/inventory-audit.constants";
import type { AuditOptions, AuditSession } from "@/types/inventory-audit.types";
import { AuditPageBoundary } from "../shared/AuditPageBoundary";
import { CreateAuditForm } from "./components/CreateAuditForm";
import { SessionDetailSidebar } from "./components/SessionDetailSidebar";

const auditScreenIcons = {
  [AuditTab.Workspace]: ClipboardCheck,
  [AuditTab.Handover]: LockKeyhole,
} as const;

export function SessionManagementPage() {
  return (
    <AuditPageBoundary>{(scope) => <SessionManagementContent {...scope} />}</AuditPageBoundary>
  );
}

function SessionManagementContent({
  options,
  warehouse,
}: {
  options: AuditOptions;
  warehouse: string;
}) {
  const auth = useAuth();
  const table = useRef<CommonTableHandle<AuditSession>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const navigate = useNavigate();
  const chooseSession = (auditId?: string) =>
    void navigate({ to: AppRoute.InventoryAuditWorkspace, search: { auditId } });
  const [dialog, setDialog] = useState<typeof AuditDialog.Create | null>(null);
  const [cancellingSession, setCancellingSession] = useState<{ id: string; code: string } | null>(
    null,
  );
  const selectedWarehouse = options.warehouses.find(
    (w) => w.code === warehouse || w.id === warehouse,
  );
  const unavailable = warehouse !== FilterValue.All && !selectedWarehouse;
  const mutation = useAuditMutation(() => table.current?.reloadCurrentPage());
  useWarehouseRealtime(
    selectedWarehouse ? [selectedWarehouse.id] : options.warehouses.map((item) => item.id),
    [RealtimeTopic.Audit],
    () => table.current?.reloadCurrentPage(),
    () => table.current?.reloadCurrentPage(),
  );
  return (
    <>
      <SubHeader
        title="Quản lý phiên giao ca"
        description="Lên lịch phiên theo ngày, phân công và theo dõi kiểm kê, bàn giao hàng hóa theo ca."
        actions={
          auth.can(Permission.AuditsWrite)
            ? [
                {
                  label: "Tạo phiên giao ca",
                  icon: <Plus />,
                  onClick: () => setDialog(AuditDialog.Create),
                  disabled: () =>
                    unavailable || options.warehouses.length === 0 || options.shifts.length === 0,
                },
              ]
            : []
        }
      />
      {options.warehouses.length === 0 && (
        <p className="mb-4 rounded-lg border p-4 text-sm text-muted-foreground">
          Bạn chưa được gán vào kho/cửa hàng đang hoạt động. Cần cấu hình trước khi kiểm kê.
        </p>
      )}
      {options.shifts.length === 0 && (
        <p className="mb-4 rounded-lg border p-4 text-sm text-muted-foreground">
          Chưa có ca làm việc. Cần khai báo ca trong phần quản trị.
        </p>
      )}
      {unavailable ? (
        <Panel>
          <p className="p-6 text-sm text-muted-foreground">
            Kho đang chọn không nằm trong danh sách kho được cấp quyền. Chọn “Tất cả kho” hoặc kho
            phù hợp trên thanh trên cùng.
          </p>
        </Panel>
      ) : (
        <Panel>
          <FilterBar
            filters={[
              { key: "q", type: "text", placeholder: "Tìm mã phiên hoặc tên kho" },
              {
                key: "warehouseId",
                type: "select",
                placeholder: "Kho / cửa hàng",
                hidden: !!selectedWarehouse,
                options: options.warehouses.map((w) => ({ value: w.id, label: w.name })),
              },
              {
                key: "status",
                type: "select",
                placeholder: "Trạng thái phiên",
                options: Object.entries(AUDIT_STATUS_MAP).map(([value, item]) => ({
                  value,
                  label: item.label,
                })),
              },
            ]}
            onSearch={setFilters}
          />
          <CommonTable<AuditSession>
            ref={table}
            rowKey="id"
            params={{ ...filters, warehouseId: selectedWarehouse?.id ?? filters["warehouseId"] }}
            minWidth={1000}
            onRowClick={(a) => setSelectedId(a.id)}
            actions={[
              { label: "Xem chi tiết", icon: <Eye />, onClick: (a) => setSelectedId(a.id) },
              ...AUDIT_SCREENS.map(({ screen, label, to }) => {
                const Icon = auditScreenIcons[screen];
                return {
                  label,
                  icon: <Icon />,
                  onClick: (a: AuditSession) => void navigate({ to, search: { auditId: a.id } }),
                };
              }),
              {
                label: "Hủy phiên",
                icon: <Ban />,
                variant: "destructive",
                hide: (a) =>
                  a.status === AuditStatus.Closed ||
                  a.status === AuditStatus.Cancelled ||
                  !auth.can(Permission.AuditsWrite),
                onClick: (a) => setCancellingSession({ id: a.id, code: a.code }),
              },
            ]}
            columns={[
              { key: "code", title: "Phiên giao ca", primary: true, allowCopy: true },
              { key: "warehouseName", title: "Kho / cửa hàng" },
              { key: "areaName", title: "Khu vực", render: (a) => a.areaName ?? "Toàn kho" },
              { key: "shiftName", title: "Ca" },
              { key: "businessDate", title: "Ngày nghiệp vụ", type: "date" },
              { key: "cutoffAt", title: "Thời điểm chốt", type: "datetime" },
              { key: "giverName", title: "Người giao" },
              { key: "status", title: "Trạng thái", type: "status", statusMap: AUDIT_STATUS_MAP },
            ]}
            fetcher={async (request) => {
              const result = await inventoryAuditService.list({
                ...filters,
                warehouseId: selectedWarehouse?.id ?? filters["warehouseId"],
                ...pageOf(request),
                sorting: request.sorting,
              });
              return { items: result.items, totalCount: result.total };
            }}
            emptyText="Chưa có phiên giao ca. Tạo lịch phiên theo ngày và ca làm việc."
          />
        </Panel>
      )}
      <CreateAuditForm
        open={dialog === AuditDialog.Create}
        onOpenChange={(open) => !open && setDialog(null)}
        options={options}
        warehouseId={selectedWarehouse?.id}
        saving={mutation.isPending}
        onSave={(input) =>
          mutation.mutate({
            run: () => inventoryAuditService.create(input),
            message: "Đã tạo lịch phiên giao ca",
            done: () => setDialog(null),
          })
        }
      />
      <FormDialog
        open={!!cancellingSession}
        onOpenChange={(open) => !open && setCancellingSession(null)}
        saving={mutation.isPending}
        config={{
          defaultColumns: 12,
          title: `Hủy phiên kiểm kê ${cancellingSession?.code ?? ""}`,
          description: "Giữ lại lịch sử phiên. Không được hủy phiên đã áp dụng điều chỉnh tồn.",
          submitLabel: "Hủy phiên",
          fields: [
            {
              key: "reason",
              label: "Lý do hủy",
              type: "textarea",
              required: true,
              placeholder: "Nhập lý do hủy phiên (ví dụ: tạo nhầm ngày/ca, đổi kế hoạch...)",
              validation: { maxLength: 500 },
            },
          ],
        }}
        onSubmit={(values) => {
          if (!cancellingSession) return;
          mutation.mutate({
            run: () =>
              inventoryAuditService.action(cancellingSession.id, AuditAction.Cancel, {
                reason: values["reason"],
              }),
            message: "Đã hủy phiên kiểm kê",
            done: () => {
              setCancellingSession(null);
              setSelectedId(null);
            },
          });
        }}
      />
      <SessionDetailSidebar
        sessionId={selectedId}
        onClose={() => setSelectedId(null)}
        onOpenInventory={chooseSession}
        onCancel={(session) => setCancellingSession(session)}
      />
    </>
  );
}
