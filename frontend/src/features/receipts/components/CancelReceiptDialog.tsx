import { FormDialog } from "@/components/common";
import { NOTE_MAX_LENGTH } from "@/constants/receipt.constants";
import { useCancelReceipt } from "@/hooks/receipt.hooks";
import type { Receipt } from "@/types/receipt.types";

enum CancelField {
  Reason = "reason",
}

/** Hủy phiếu Nháp, bắt buộc nhập lý do. */
export function CancelReceiptDialog({ receipt, onClose, onDone }: { receipt: Receipt | null; onClose: () => void; onDone: () => void }) {
  const cancel = useCancelReceipt(() => { onClose(); onDone(); });
  if (!receipt) return null;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      width="md"
      saving={cancel.isPending}
      onSubmit={(v) => cancel.mutate({ id: receipt.id, reason: String(v[CancelField.Reason]) })}
      config={{
        title: "Hủy phiếu nhập",
        description: `${receipt.code} · phiếu đã hủy không thể khôi phục.`,
        submitLabel: "Hủy phiếu",
        defaultColumns: 12,
        fields: [
          { key: CancelField.Reason, type: "textarea", label: "Lý do hủy", required: true, rows: 3, placeholder: "Nhập lý do hủy phiếu",
            validation: { maxLength: NOTE_MAX_LENGTH, errorMessage: "Nhập lý do hủy" } },
        ],
      }}
    />
  );
}
