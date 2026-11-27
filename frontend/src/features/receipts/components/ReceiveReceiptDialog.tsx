import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Trash2 } from "lucide-react";
import { ViewDialog } from "@/components/common";
import { DataTable, Th } from "@/components/app/table-kit";
import { EpcScanInput } from "@/components/app/EpcScanInput";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useReceiptDetail } from "@/hooks/receipt.hooks";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { RECEIPT_REALTIME_INTERVAL_MS, ReceiptQueryKey } from "@/constants/receipt.constants";
import { receiptService } from "@/services/receipt.service";
import { getErrorMessage } from "@/lib/admin-api";
import { ReceiptStatus, type ReceiptTagRead } from "@/types/receipt.types";

const ReceivingAction = { Complete: "complete" } as const;
export function ReceiveReceiptDialog({
  id,
  onClose,
  onDone,
}: {
  id: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  if (!id) return null;
  return <ReceivingWorkspace key={id} id={id} onClose={onClose} onDone={onDone} />;
}

function ReceivingWorkspace({
  id,
  onClose,
  onDone,
}: {
  id: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const receipt = useReceiptDetail(id, true);
  const finished = useRef(false);
  const reads = useQuery({
    queryKey: [ReceiptQueryKey.Reads, id],
    queryFn: () => receiptService.reads(id),
    enabled: receipt.data?.status === ReceiptStatus.Draft,
    refetchInterval: receipt.data?.status === ReceiptStatus.Draft ? RECEIPT_REALTIME_INTERVAL_MS : false,
  });
  const [reason, setReason] = useState("");
  const [processing, setProcessing] = useState(0);
  const [lastError, setLastError] = useState("");
  const [lastAccepted, setLastAccepted] = useState("");
  const [scanRevision, setScanRevision] = useState(0);
  const setReads = (v: ReceiptTagRead[]) => client.setQueryData([ReceiptQueryKey.Reads, id], v);
  const complete = useApiMutation({
    mutationFn: () => receiptService.complete(id, reason.trim()),
    success: (saved) => ({ title: "Phiếu nhập đã hoàn tất", description: saved.code }),
    onSuccess: (saved) => {
      finished.current = true;
      client.setQueryData([ReceiptQueryKey.Detail, id], saved);
      onDone();
      onClose();
    },
  });
  useEffect(() => {
    if (receipt.data?.status !== ReceiptStatus.Completed || complete.isPending || finished.current) return;
    finished.current = true;
    toast.success("Phiếu nhập đã hoàn tất", { description: receipt.data.code });
    onDone();
    onClose();
  }, [receipt.data, complete.isPending, onDone, onClose]);
  const remove = useApiMutation({
    mutationFn: (tagId: string) => receiptService.removeRead(id, tagId),
    success: "Đã gỡ EPC khỏi phiếu",
    onSuccess: (v) => {
      setReads(v);
      setScanRevision((n) => n + 1);
    },
  });
  const rows = reads.data ?? [];
  const lines = receipt.data?.lines ?? [];
  const mismatch = lines.some((l) => rows.filter((r) => r.lineId === l.id).length !== l.quantity);
  const blocked =
    complete.isPending || remove.isPending || receipt.data?.status !== ReceiptStatus.Draft;
  const scan = async (epc: string) => {
    setProcessing((n) => n + 1);
    try {
      const result = await receiptService.receive(id, epc);
      setReads(result);
      setLastAccepted(epc);
      setLastError("");
    } catch (e) {
      setLastError(`${epc}: ${getErrorMessage(e)}`);
      throw e;
    } finally {
      setProcessing((n) => n - 1);
    }
  };
  return (
    <ViewDialog
      open
      onOpenChange={(v) => !v && !complete.isPending && onClose()}
      className="max-w-4xl"
      config={{
        title: `Nhận hàng · ${receipt.data?.code ?? "Phiếu nhập"}`,
        subtitle: receipt.data?.warehouseName ?? "Đang tải phiếu…",
        data: {},
        actions: [
          {
            key: ReceivingAction.Complete,
            label: "Xác nhận nhập kho",
            icon: <CheckCircle2 />,
            disabled: () =>
              blocked ||
              processing > 0 ||
              reads.isPending ||
              !!reads.error ||
              !rows.length ||
              (mismatch && !reason.trim()),
            onClick: () => complete.mutate(),
          },
        ],
        content: (
          <div className="space-y-4">
            {(receipt.error || reads.error) && (
              <p className="text-destructive">{getErrorMessage(receipt.error ?? reads.error)}</p>
            )}
            <div className="flex items-center justify-between rounded-xl bg-primary/5 p-4">
              <div>
                <p className="text-sm font-semibold">Đối chiếu hàng thực nhận</p>
                <p className="text-xs text-muted-foreground">
                  Mỗi EPC tính một món. Barcode được dùng khi lập danh sách SKU dự kiến.
                </p>
              </div>
              <p className="text-2xl font-semibold text-primary">
                {rows.length}
                <span className="text-sm text-muted-foreground">
                  {" "}
                  / {lines.reduce((s, l) => s + l.quantity, 0)}
                </span>
              </p>
            </div>
            <EpcScanInput
              autoScan
              hideControls
              key={scanRevision}
              onScan={scan}
              disabled={blocked || reads.isPending || !!reads.error}
            />
            {lastError ? (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-destructive">
                {lastError}
              </p>
            ) : (
              lastAccepted && (
                <p className="text-xs text-emerald-700">Đã ghi nhận: {lastAccepted}</p>
              )
            )}
            <DataTable minWidth={0}>
              <thead>
                <tr>
                  <Th>SKU / Tên hàng</Th>
                  <Th>Dự kiến</Th>
                  <Th>Thực nhận</Th>
                  <Th>Chênh lệch</Th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const actual = rows.filter((r) => r.lineId === l.id).length;
                  return (
                    <tr key={l.id}>
                      <td>
                        <p className="font-semibold">{l.skuCode}</p>
                        <p className="text-xs text-muted-foreground">{l.skuName}</p>
                      </td>
                      <td>{l.quantity}</td>
                      <td>{actual}</td>
                      <td
                        className={
                          actual !== l.quantity
                            ? "font-semibold text-amber-700"
                            : "text-emerald-700"
                        }
                      >
                        {actual - l.quantity > 0 ? "+" : ""}
                        {actual - l.quantity}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
            {mismatch && (
              <label className="block space-y-2 text-sm font-medium">
                Lý do chênh lệch <span className="text-destructive">*</span>
                <Textarea
                  value={reason}
                  maxLength={1000}
                  disabled={blocked}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ghi rõ số lượng thiếu/thừa và kết quả kiểm tra thực tế"
                />
              </label>
            )}
            <details className="rounded-xl border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                EPC đã nhận ({rows.length})
              </summary>
              <div className="mt-3 max-h-48 overflow-auto">
                <DataTable minWidth={0}>
                  <thead>
                    <tr>
                      <Th>EPC</Th>
                      <Th>SKU</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.tagId}>
                        <td className="font-mono text-xs">{r.epc}</td>
                        <td>{r.skuCode}</td>
                        <td>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Gỡ ${r.epc}`}
                            disabled={blocked || processing > 0}
                            onClick={() => remove.mutate(r.tagId)}
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              </div>
            </details>
            <p className="text-xs text-muted-foreground">
              Chốt phiếu sẽ cộng tồn theo số EPC hợp lệ thực nhận. Danh sách quét được lưu theo
              phiếu để tiếp tục sau.
            </p>
          </div>
        ),
      }}
    />
  );
}
