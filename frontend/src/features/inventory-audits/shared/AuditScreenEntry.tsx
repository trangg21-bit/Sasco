import { useCallback, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ComboSelect, SubHeader } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AppRoute, getErrorMessage } from "@/lib/admin-api";
import { AuditQuery, AuditStatus } from "@/constants/inventory-audit.constants";
import { inventoryAuditService } from "@/services/inventory-audit.service";

export function AuditScreenEntry({
  title,
  description,
  children,
  warehouseId,
  chooseSession,
}: {
  title: string;
  description: string;
  children: ReactNode;
  warehouseId: string | undefined;
  chooseSession: (id?: string) => void;
}) {
  const sessions = useQuery({
    queryKey: [AuditQuery.Root, AuditQuery.Sessions, warehouseId],
    queryFn: () => inventoryAuditService.list({ warehouseId, page: 1, pageSize: 50 }),
  });
  const activeList: string[] = [
    AuditStatus.Working,
    AuditStatus.Counting,
    AuditStatus.Reconciling,
    AuditStatus.Counted,
  ];
  const loadSessions = useCallback(
    async (q: string) => {
      const page = await inventoryAuditService.list({ warehouseId, q, page: 1, pageSize: 50 });
      const sorted = [...page.items].sort((x, y) => {
        const xA = activeList.includes(x.status) ? 1 : 0;
        const yA = activeList.includes(y.status) ? 1 : 0;
        return yA - xA;
      });
      return sorted.map((a) => ({
        value: a.id,
        label: `${a.code} · ${a.warehouseName} · ${a.shiftName}${
          activeList.includes(a.status)
            ? " (Đang làm việc)"
            : a.status === AuditStatus.Closed
              ? " (Đã chốt)"
              : a.status === AuditStatus.Scheduled
                ? " (Đã lên lịch)"
                : ""
        }`,
      }));
    },
    [warehouseId],
  );
  return (
    <>
      <SubHeader title={title} description={description} />
      <Panel className="mb-4">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Label htmlFor="audit-session-selector">Phiên giao ca</Label>
            <ComboSelect
              id="audit-session-selector"
              className="min-w-64 flex-1"
              value={null}
              searchable
              placeholder={sessions.isPending ? "Đang tải phiên…" : "Chọn phiên giao ca"}
              options={[...(sessions.data?.items ?? [])]
                .sort((x, y) => {
                  const xA = activeList.includes(x.status) ? 1 : 0;
                  const yA = activeList.includes(y.status) ? 1 : 0;
                  return yA - xA;
                })
                .map((a) => ({
                  value: a.id,
                  label: `${a.code} · ${a.warehouseName} · ${a.shiftName}${
                    activeList.includes(a.status)
                      ? " (Đang làm việc)"
                      : a.status === AuditStatus.Closed
                        ? " (Đã chốt)"
                        : a.status === AuditStatus.Scheduled
                          ? " (Đã lên lịch)"
                          : ""
                  }`,
                }))}
              loadOptions={loadSessions}
              onChange={(value) => value && chooseSession(String(value))}
            />
            <Button variant="outline" asChild>
              <Link to={AppRoute.InventoryAuditSessions}>Quản lý phiên giao ca</Link>
            </Button>
          </div>
          {sessions.isError ? (
            <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
              <span>{getErrorMessage(sessions.error)}</span>
              <Button variant="outline" size="sm" onClick={() => void sessions.refetch()}>
                Thử lại
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {sessions.data?.total === 0
                ? "Chưa có phiên giao ca trong phạm vi kho này. Tạo phiên tại màn Quản lý phiên giao ca để bắt đầu."
                : "Chọn phiên ở trên để tải dữ liệu và thực hiện nghiệp vụ. Các thao tác ghi chỉ được bật sau khi chọn phiên hợp lệ."}
            </p>
          )}
        </div>
      </Panel>
      {children}
    </>
  );
}
