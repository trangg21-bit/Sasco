import { AlertTriangle } from "lucide-react";
import { FormDialog, type FormField } from "@/components/common";
import { NOTE_MAX_LENGTH } from "@/constants/receipt.constants";
import { useCancelReceipt, useReverseReceipt } from "@/hooks/receipt.hooks";
import { ReceiptStatus, type Receipt } from "@/types/receipt.types";

enum CancelField {
  Warning = "warning",
  Reason = "reason",
}

/** Cảnh báo đặt ngay trên ô lý do, trước khi người dùng bấm nút hủy. */
const deductionWarning: FormField = {
  key: CancelField.Warning,
  type: "template",
  layout: { columns: 12 },
  render: () => (
    <div
      role="note"
      className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <p className="min-w-0 leading-relaxed font-medium text-warning">
        Nếu hủy phiếu thì số lượng tồn tương ứng với phiếu này trong kho sẽ trừ đi
      </p>
    </div>
  ),
};

/**
 * Hủy phiếu, bắt buộc nhập lý do. Phiếu Nháp hủy ngay; phiếu đã Hoàn tất thì đảo nhập kho
 * (trừ lại tồn, vô hiệu RFID) nên có cảnh báo riêng và chỉ người có quyền hủy phiếu đã hoàn tất mới mở được.
 */
export function CancelReceiptDialog({ receipt, onClose, onDone }: { receipt: Receipt | null; onClose: () => void; onDone: () => void }) {
  const done = () => { onClose(); onDone(); };
  const cancel = useCancelReceipt(done);
  const reverse = useReverseReceipt(done);
  if (!receipt) return null;
  const completed = receipt.status === ReceiptStatus.Completed;
  const action = completed ? reverse : cancel;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      saving={action.isPending}
      onSubmit={(v) => action.mutate({ id: receipt.id, reason: String(v[CancelField.Reason]) })}
      config={{
        title: completed ? "Hủy phiếu đã hoàn tất" : "Hủy phiếu nhập",
        description: completed
          ? `${receipt.code} · hệ thống sẽ trừ lại tồn kho và vô hiệu RFID đã tạo. Chỉ hủy được khi hàng chưa bán, xuất hay chuyển đi. Phiếu đã hủy không thể khôi phục.`
          : `${receipt.code} · phiếu đã hủy không thể khôi phục.`,
        submitLabel: completed ? "Hủy phiếu và trừ tồn" : "Hủy phiếu",
        defaultColumns: 12,
        // Phiếu Nháp chưa cộng tồn kho nên chỉ phiếu đã hoàn tất mới cần cảnh báo trừ tồn.
        fields: [
          ...(completed ? [deductionWarning] : []),
          { key: CancelField.Reason, type: "textarea", label: "Lý do hủy", required: true, rows: 3, placeholder: "Nhập lý do hủy phiếu",
            validation: { maxLength: NOTE_MAX_LENGTH, errorMessage: "Nhập lý do hủy" } },
        ],
      }}
    />
  );
}
