import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CommonTable, type TableColumn } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { IMPORT_FILE_EXTENSION, MAX_IMPORT_FILE_BYTES, MAX_RECEIPT_LINES } from "@/constants/receipt.constants";
import { useDownloadReceiptImportTemplate, useImportReceiptLines } from "@/hooks/receipt.hooks";
import { DuplicateMode, type ImportError, type ReceiptLineInput } from "@/types/receipt.types";

const DUPLICATE_LABEL: Record<DuplicateMode, string> = {
  [DuplicateMode.Error]: "Báo lỗi dòng trùng SKU",
  [DuplicateMode.Merge]: "Cộng dồn số lượng dòng trùng SKU",
};

/** Lỗi import kèm `id` (= số dòng Excel) làm khóa dòng của bảng. */
type ImportErrorRow = ImportError & { id: number };

const errorColumns: TableColumn<ImportErrorRow>[] = [
  { key: "row", title: "Dòng Excel", type: "number" },
  { key: "message", title: "Lỗi" },
];

/** Import danh sách sản phẩm từ file Excel: kiểm tra, xem lỗi theo dòng, rồi nạp các dòng hợp lệ vào phiếu. */
export function ImportLinesDialog({ open, onOpenChange, onApply }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (lines: ReceiptLineInput[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateMode>(DuplicateMode.Error);
  const check = useImportReceiptLines();
  const template = useDownloadReceiptImportTemplate();
  const result = check.data;

  const pick = (picked: File | undefined) => {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(IMPORT_FILE_EXTENSION)) return void toast.error(`Chỉ nhận file Excel ${IMPORT_FILE_EXTENSION}`);
    if (picked.size > MAX_IMPORT_FILE_BYTES) return void toast.error(`File tối đa ${MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB`);
    setFile(picked);
    check.reset();
  };
  const close = (o: boolean) => { onOpenChange(o); if (!o) { setFile(null); check.reset(); } };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl gap-0 p-0">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base">Import danh sách sản phẩm</DialogTitle>
          <DialogDescription>Tải file Excel theo mẫu (tối đa {MAX_RECEIPT_LINES.toLocaleString("vi-VN")} dòng). Các dòng hợp lệ sẽ được thêm vào phiếu.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={input} type="file" hidden accept={IMPORT_FILE_EXTENSION} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            <Button type="button" variant="outline" onClick={() => input.current?.click()}><FileSpreadsheet />{file ? "Đổi file" : "Chọn file Excel"}</Button>
            {file && <span className="min-w-0 truncate text-sm">{file.name}</span>}
            <Button type="button" variant="ghost" className="ml-auto" disabled={template.isPending} onClick={() => template.mutate()}><Download />Tải file mẫu</Button>
          </div>
          <RadioGroup value={duplicates} onValueChange={(v) => setDuplicates(v as DuplicateMode)} className="flex flex-wrap gap-x-5 gap-y-2">
            {Object.values(DuplicateMode).map((mode) => (
              <Label key={mode} className="flex cursor-pointer items-center gap-2 text-sm font-normal"><RadioGroupItem value={mode} />{DUPLICATE_LABEL[mode]}</Label>
            ))}
          </RadioGroup>
          {result && (
            <div className="space-y-2">
              <p className="text-sm">
                <span className="font-medium text-success">{result.lines.length.toLocaleString("vi-VN")} dòng hợp lệ</span>
                {result.errors.length > 0 && <>, <span className="font-medium text-destructive">{result.errors.length.toLocaleString("vi-VN")} dòng lỗi</span></>}
                {" "}trên tổng {result.totalRows.toLocaleString("vi-VN")} dòng.
              </p>
              {result.errors.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-border">
                  <CommonTable<ImportErrorRow> rowKey="id" columns={errorColumns} data={result.errors.map((e) => ({ ...e, id: e.row }))}
                    enablePaging={false} showIndex={false} minHeight={0} minWidth={0} />
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="items-center border-t border-border px-6 py-3">
          <Button type="button" variant="ghost" onClick={() => close(false)}>Đóng</Button>
          <Button type="button" variant={result ? "outline" : "default"} disabled={!file || check.isPending} onClick={() => check.mutate({ file: file!, duplicates })}>
            {check.isPending && <Loader2 className="animate-spin" />}Kiểm tra file
          </Button>
          {result && result.lines.length > 0 && (
            <Button type="button" onClick={() => { onApply(result.lines); close(false); }}>Thêm {result.lines.length.toLocaleString("vi-VN")} dòng vào phiếu</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
