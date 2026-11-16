import { useEffect, useState } from "react";
import { CheckCircle2, FilePen, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { FormDialog, type FormValues, type Option } from "@/components/common";
import { Button } from "@/components/ui/button";
import { ReceiptFormAction } from "@/constants/receipt.constants";
import { useReceiptDetail, useSaveAndCompleteReceipt, useSaveReceipt } from "@/hooks/receipt.hooks";
import { getErrorMessage } from "@/lib/admin-api";
import { skuLabel } from "@/hooks/sku.hooks";
import type { ImportedLine } from "@/types/receipt.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";
import { mergeImportedLines, receiptFormConfig, toReceiptInput } from "../receipt.form";
import { ImportLinesDialog } from "./ImportLinesDialog";

export type ReceiptFormMode = { kind: "create" } | { kind: "edit"; id: string };

/** Hộp thoại tạo mới hoặc sửa phiếu nhập (`mode` null = đóng). Sửa thì tải chi tiết phiếu trước khi hiện form. */
export function ReceiptFormDialog({ mode, onClose, warehouses, onDone }: {
  mode: ReceiptFormMode | null;
  onClose: () => void;
  warehouses: AssignedWarehouse[];
  onDone: () => void;
}) {
  const detail = useReceiptDetail(mode?.kind === "edit" ? mode.id : null);
  useEffect(() => { if (detail.error) toast.error(getErrorMessage(detail.error)); }, [detail.error]);
  const receipt = mode?.kind === "edit" ? (detail.data ?? null) : null;

  const finish = () => { onClose(); onDone(); };
  const save = useSaveReceipt(receipt, finish);
  const saveAndComplete = useSaveAndCompleteReceipt(receipt, finish);
  const [importInto, setImportInto] = useState<((lines: ImportedLine[]) => void) | null>(null);
  /** Nhãn SKU của dòng đã nhập vào form từ file import (dòng đã lưu lấy từ chi tiết phiếu) */
  const [importedLabels, setImportedLabels] = useState<Option[]>([]);
  const skuLabels: Option[] = [
    ...(receipt?.lines ?? []).map((l) => ({ value: l.skuId, label: skuLabel({ code: l.skuCode, name: l.skuName }) })),
    ...importedLabels,
  ];

  if (!mode || (mode.kind === "edit" && !receipt)) return null;

  return (
    <>
      <FormDialog
        open
        className="max-w-6xl"
        onOpenChange={(o) => !o && onClose()}
        saving={save.isPending || saveAndComplete.isPending}
        actions={[
          { key: ReceiptFormAction.SaveDraft, label: "Lưu nháp", icon: <FilePen /> },
          { key: ReceiptFormAction.SaveAndComplete, label: "Lưu và hoàn tất", icon: <CheckCircle2 /> },
        ]}
        onSubmit={(values: FormValues, action) => {
          const input = toReceiptInput(values);
          if (action === ReceiptFormAction.SaveAndComplete) saveAndComplete.mutate(input);
          else save.mutate(input);
        }}
        config={receiptFormConfig({
          receipt,
          warehouses,
          skuLabels,
          linesToolbar: ({ rows, setRows }) => (
            <Button type="button" variant="outline" size="sm" onClick={() => setImportInto(() => (lines: ImportedLine[]) => {
              setImportedLabels((prev) => [...prev, ...lines.map((l) => ({ value: l.skuId, label: skuLabel({ code: l.skuCode, name: l.skuName }) }))]);
              setRows(mergeImportedLines(rows, lines));
            })}>
              <FileSpreadsheet className="size-4" />Import Excel
            </Button>
          ),
        })}
      />
      <ImportLinesDialog open={importInto !== null} onOpenChange={(o) => !o && setImportInto(null)} onApply={(lines) => importInto?.(lines)} />
    </>
  );
}
