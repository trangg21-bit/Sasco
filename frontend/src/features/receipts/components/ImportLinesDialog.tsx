import { ExcelImportDialog } from "@/components/app/ExcelImportDialog";
import { MAX_RECEIPT_LINES } from "@/constants/receipt.constants";
import { useDownloadReceiptImportTemplate, useImportReceiptLines } from "@/hooks/receipt.hooks";
import { DuplicateMode, type ImportedLine } from "@/types/receipt.types";

const DUPLICATE_LABEL: Record<DuplicateMode, string> = {
  [DuplicateMode.Error]: "Báo lỗi dòng trùng SKU",
  [DuplicateMode.Merge]: "Cộng dồn số lượng dòng trùng SKU",
};

/** Import danh sách sản phẩm từ file Excel: kiểm tra, xem lỗi theo dòng, rồi nạp các dòng hợp lệ vào phiếu. */
export function ImportLinesDialog({ open, onOpenChange, onApply }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (lines: ImportedLine[]) => void;
}) {
  const check = useImportReceiptLines();
  const template = useDownloadReceiptImportTemplate();
  return (
    <ExcelImportDialog open={open} onOpenChange={onOpenChange} title="Import danh sách sản phẩm"
      description={`Tải file Excel theo mẫu, cột "Mã SKU" điền mã SKU (tối đa ${MAX_RECEIPT_LINES.toLocaleString("vi-VN")} dòng). Các dòng hợp lệ sẽ được thêm vào phiếu.`}
      duplicateLabels={DUPLICATE_LABEL} defaultDuplicate={DuplicateMode.Error} check={check} template={template}
      validCount={(r) => r.lines.length} applyLabel={(r) => `Thêm ${r.lines.length.toLocaleString("vi-VN")} dòng vào phiếu`}
      onApply={(r, close) => { onApply(r.lines); close(); }} />
  );
}
