import { useState } from "react";
import { CheckCheck, Download, History, LockKeyhole, UserCheck } from "lucide-react";
import { CommonTable, ComboSelect, FormDialog } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/components/app/AuthProvider";
import { Permission } from "@/lib/admin-api";
import {
  AuditAction,
  AuditAdjustment,
  AuditBasis,
  AuditConfirmation,
  AuditDifferenceStatus,
  AuditStatus,
  AUDIT_EVENT_LABEL,
  AUDIT_KIND_LABEL,
  AUDIT_REASON_LABEL,
} from "@/constants/inventory-audit.constants";
import { useAuditMutation } from "@/hooks/inventory-audit.hooks";
import { inventoryAuditService } from "@/services/inventory-audit.service";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { downloadAuditCsv } from "../../shared/audit-export";

export function AuditHandoverPanel({ detail }: { detail: AuditDetail }) {
  const auth = useAuth();
  const a = detail.audit;
  const applied = detail.adjustments.some((x) => x.status === AuditAdjustment.Applied);
  const [basis, setBasis] = useState<string>(
    a.handoverBasis ?? (applied ? AuditBasis.AdjustedActual : AuditBasis.System),
  );
  const [closing, setClosing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const mutation = useAuditMutation();
  const terminal = a.status === AuditStatus.Closed || a.status === AuditStatus.Cancelled;
  const unresolved = detail.differences.filter(
    (d) =>
      d.runId === a.selectedRunId &&
      [AuditDifferenceStatus.Open, AuditDifferenceStatus.Recount].includes(
        d.status as typeof AuditDifferenceStatus.Open | typeof AuditDifferenceStatus.Recount,
      ),
  ).length;
  const pending = detail.adjustments.filter(
    (x) => x.status === AuditAdjustment.Pending || x.status === AuditAdjustment.Approved,
  ).length;
  const action = (
    kind: (typeof AuditAction)[keyof typeof AuditAction],
    data: unknown,
    message: string,
    done?: () => void,
  ) =>
    mutation.mutate({
      run: () => inventoryAuditService.action(a.id, kind, data),
      message,
      ...(done ? { done } : {}),
    });
  const date = (value: string | null) =>
    value ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Bangkok" }) : "Chưa xác nhận";
  const exportMinutes = () =>
    downloadAuditCsv(
      `${a.code}-bien-ban`,
      ["Biên bản kiểm kê / giao ca", a.code],
      [
        ["Kho / khu vực", `${a.warehouseName} / ${a.areaName ?? "Toàn kho"}`],
        ["Ca", a.shiftName],
        ["Thời điểm chốt", date(a.cutoffAt)],
        ["Người giao", a.giverName],
        ["Người nhận", a.receiverName],
        ["Xác nhận người giao", date(a.giverConfirmedAt)],
        ["Xác nhận người nhận", date(a.receiverConfirmedAt)],
        ["Trạng thái", a.status],
        ["Chính sách bàn giao", a.handoverBasis ?? "Chưa chốt"],
        [],
        [
          "SKU",
          "Tên hàng",
          "Đầu ca",
          "Nhập",
          "Trả lại",
          "Bán",
          "Xuất",
          "Điều chỉnh trong ca",
          "Dự kiến",
          "Thực tế",
          "Chênh lệch",
          "Bàn giao",
        ],
        ...detail.lines.map((l) => [
          l.skuCode,
          l.productName,
          l.openingQuantity,
          l.receiptQuantity,
          l.returnQuantity,
          l.soldQuantity,
          l.issueQuantity,
          l.adjustmentQuantity,
          l.expectedQuantity,
          l.actualQuantity,
          l.differenceQuantity,
          l.handoverQuantity,
        ]),
        [],
        ["EPC chênh lệch", "Loại", "Nguyên nhân", "Diễn giải"],
        ...detail.differences
          .filter((d) => d.runId === a.selectedRunId)
          .map((d) => [
            d.epc,
            AUDIT_KIND_LABEL[d.kind],
            d.reasonCode ? AUDIT_REASON_LABEL[d.reasonCode] : "",
            d.reasonNote,
          ]),
        [],
        ["Lượt quét", "Thiết bị", "Bắt đầu", "Kết thúc", "Đếm tay"],
        ...detail.runs.map((r) => [
          r.runNo,
          r.deviceCode,
          date(r.startedAt),
          r.finishedAt ? date(r.finishedAt) : "",
          r.manualCount,
        ]),
      ],
    );
  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <h2 className="font-semibold">Biên bản kiểm kê & bàn giao</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setHistoryOpen(true)}>
              <History />
              Lịch sử thao tác
            </Button>
            <Button variant="outline" onClick={exportMinutes}>
              <Download />
              Xuất biên bản CSV
            </Button>
          </div>
        </div>
        <div className="grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {a.warehouseName} · {a.areaName ?? "Toàn kho / cửa hàng"} · {a.shiftName}
              <br />
              Chốt số liệu: {date(a.cutoffAt)}
            </p>
            <div className="rounded-lg border p-4 text-sm">
              <p className="font-medium">Người giao: {a.giverName}</p>
              <p className="mt-1 text-xs text-muted-foreground">{date(a.giverConfirmedAt)}</p>
              {!terminal && auth.can(Permission.AuditsClose) && auth.user?.id === a.giverId && (
                <Button
                  className="mt-3"
                  variant="outline"
                  disabled={
                    mutation.isPending || a.status !== AuditStatus.Counted || !!a.giverConfirmedAt
                  }
                  onClick={() =>
                    action(
                      AuditAction.Confirm,
                      { role: AuditConfirmation.Giver },
                      "Đã xác nhận bên giao",
                    )
                  }
                >
                  <UserCheck />
                  Xác nhận giao
                </Button>
              )}
            </div>
            <div className="rounded-lg border p-4 text-sm">
              <p className="font-medium">Người nhận: {a.receiverName}</p>
              <p className="mt-1 text-xs text-muted-foreground">{date(a.receiverConfirmedAt)}</p>
              {!terminal && auth.can(Permission.AuditsClose) && auth.user?.id === a.receiverId && (
                <Button
                  className="mt-3"
                  variant="outline"
                  disabled={
                    mutation.isPending ||
                    a.status !== AuditStatus.Counted ||
                    !!a.receiverConfirmedAt
                  }
                  onClick={() =>
                    action(
                      AuditAction.Confirm,
                      { role: AuditConfirmation.Receiver },
                      "Đã xác nhận bên nhận",
                    )
                  }
                >
                  <UserCheck />
                  Xác nhận nhận
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
            <h3 className="font-semibold">Điều kiện hoàn tất</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                {a.selectedRunId && a.status !== AuditStatus.Counting ? "✓" : "○"} Đã kết thúc lượt
                quét
              </li>
              <li>
                {unresolved === 0 ? "✓" : "○"} Chênh lệch chưa xử lý: {unresolved}
              </li>
              <li>
                {pending === 0 ? "✓" : "○"} Đề nghị điều chỉnh chưa hoàn tất: {pending}
              </li>
              <li>{a.countedAt ? "✓" : "○"} Đã xác nhận kết quả kiểm đếm</li>
              <li>
                {a.giverConfirmedAt && a.receiverConfirmedAt ? "✓" : "○"} Đủ xác nhận người giao và
                người nhận
              </li>
            </ul>
            {!terminal && auth.can(Permission.AuditsWrite) && (
              <Button
                variant="outline"
                disabled={
                  mutation.isPending ||
                  a.status !== AuditStatus.Reconciling ||
                  unresolved > 0 ||
                  pending > 0
                }
                onClick={() => action(AuditAction.Count, {}, "Đã xác nhận kết quả kiểm đếm")}
              >
                <CheckCheck />
                Xác nhận kiểm đếm
              </Button>
            )}
            <div className="space-y-2">
              <Label>Chính sách tồn bàn giao</Label>
              <ComboSelect
                value={basis}
                disabled={terminal || mutation.isPending}
                clearable={false}
                onChange={(value) => value && setBasis(String(value))}
                options={[
                  { value: AuditBasis.System, label: "Theo sổ hệ thống (giữ hồ sơ chênh lệch)" },
                  { value: AuditBasis.AdjustedActual, label: "Theo thực tế đã điều chỉnh" },
                ]}
              />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Bàn giao theo thực tế yêu cầu bút toán điều chỉnh hợp lệ. Tồn bàn giao sẽ làm tồn đầu
              ca sau. Phiên đã chốt chỉ được xem.
            </p>
            {!terminal && auth.can(Permission.AuditsClose) && (
              <Button
                disabled={
                  mutation.isPending ||
                  a.status !== AuditStatus.Counted ||
                  !a.giverConfirmedAt ||
                  !a.receiverConfirmedAt
                }
                onClick={() => setClosing(true)}
              >
                <LockKeyhole />
                Chốt tồn & giao ca
              </Button>
            )}
            {a.closedAt && (
              <p className="text-sm font-medium text-success">
                Đã hoàn tất bàn giao lúc {date(a.closedAt)}.
              </p>
            )}
          </div>
        </div>
        <CommonTable
          data={detail.lines}
          rowKey="id"
          minHeight={0}
          minWidth={900}
          columns={[
            { key: "skuCode", title: "SKU", primary: true },
            { key: "productName", title: "Tên hàng" },
            { key: "expectedQuantity", title: "Dự kiến", type: "number" },
            { key: "actualQuantity", title: "Thực tế", type: "number" },
            { key: "differenceQuantity", title: "Chênh lệch", type: "number" },
            { key: "handoverQuantity", title: "Đã bàn giao", type: "number" },
          ]}
        />
      </Panel>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <div className="flex items-center gap-2">
              <History className="size-5 text-primary" />
              <DialogTitle>Lịch sử thao tác</DialogTitle>
            </div>
            <DialogDescription>
              Nhật ký toàn bộ các sự kiện và thao tác diễn ra trong phiên giao ca {a.code}.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-auto px-6 py-2">
            <CommonTable
              data={detail.events}
              rowKey="id"
              minHeight={0}
              emptyText="Chưa có thao tác nào được ghi nhận."
              columns={[
                { key: "eventType", title: "Thao tác", valueMap: AUDIT_EVENT_LABEL },
                { key: "createdAt", title: "Thời điểm", type: "datetime" },
                { key: "actorName", title: "Người thao tác" },
              ]}
            />
          </div>
          <DialogFooter className="border-t px-6 py-3">
            <Button variant="outline" onClick={() => setHistoryOpen(false)}>
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <FormDialog
        open={closing}
        onOpenChange={setClosing}
        saving={mutation.isPending}
        config={{
          defaultColumns: 12,
          title: "Xác nhận chốt giao ca",
          description:
            "Sau khi chốt, kết quả và biên bản được khóa sửa. Tồn bàn giao chuyển sang ca tiếp theo.",
          submitLabel: "Chốt giao ca",
          fields: [
            {
              key: "confirmed",
              label: "Tôi xác nhận đã kiểm tra số liệu và chính sách bàn giao",
              type: "checkbox",
              validation: {
                custom: (value) => (value === true ? null : "Cần xác nhận trước khi chốt."),
              },
            },
          ],
        }}
        onSubmit={() =>
          action(AuditAction.Close, { basis }, "Đã chốt tồn và bàn giao ca", () =>
            setClosing(false),
          )
        }
      />
    </>
  );
}
