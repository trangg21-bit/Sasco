import { useRef, useState } from "react";
import { Check, Download, FileCheck2, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CommonTable, type TableColumn } from "@/components/common";
import { MODAL_WIDTH_CLASS } from "@/components/common/layout";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { IMPORT_FILE_EXTENSION, MAX_IMPORT_FILE_BYTES } from "@/constants/import.constants";
import type { ImportCheck, ImportError } from "@/types/import.types";

/** Lỗi import kèm `id` (= số dòng Excel) làm khóa dòng của bảng. */
type ImportErrorRow = ImportError & { id: number };

const errorColumns: TableColumn<ImportErrorRow>[] = [
  { key: "row", title: "Dòng Excel", type: "number" },
  { key: "message", title: "Lỗi" },
];

/** Phần của một mutation mà hộp thoại cần (khớp kết quả `useMutation`). */
interface CheckMutation<TResult, TDuplicate extends string> {
  mutate: (vars: { file: File; duplicates: TDuplicate }) => void;
  reset: () => void;
  isPending: boolean;
  data: TResult | undefined;
}

export interface ExcelImportDialogProps<TResult extends ImportCheck, TDuplicate extends string> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Cách xử lý dòng trùng: nhãn của từng lựa chọn (khóa là giá trị gửi lên API). Bỏ trống để ẩn phần chọn và luôn dùng `defaultDuplicate`. */
  duplicateLabels?: Record<TDuplicate, string>;
  defaultDuplicate: TDuplicate;
  /** Kiểm tra file (chưa ghi gì) */
  check: CheckMutation<TResult, TDuplicate>;
  template: { mutate: () => void; isPending: boolean };
  /** Số dòng hợp lệ của kết quả, và nút áp dụng; `close` đóng hộp thoại và xóa file đang chọn */
  validCount: (result: TResult) => number;
  applyLabel: (result: TResult) => string;
  applying?: boolean;
  onApply: (result: TResult, close: () => void) => void;
}

/** Hộp thoại import file Excel dùng chung: chọn file → kiểm tra, xem lỗi theo dòng → áp dụng các dòng hợp lệ. */
export function ExcelImportDialog<TResult extends ImportCheck, TDuplicate extends string>({
  open, onOpenChange, title, description, duplicateLabels, defaultDuplicate, check, template, validCount, applyLabel, applying = false, onApply,
}: ExcelImportDialogProps<TResult, TDuplicate>) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [duplicates, setDuplicates] = useState<TDuplicate>(defaultDuplicate);
  const result = check.data;

  const pick = (picked: File | undefined) => {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(IMPORT_FILE_EXTENSION)) return void toast.error(`Chỉ nhận file Excel ${IMPORT_FILE_EXTENSION}`);
    if (picked.size > MAX_IMPORT_FILE_BYTES) return void toast.error(`File tối đa ${MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB`);
    setFile(picked);
    check.reset();
  };
  const close = (o: boolean) => { onOpenChange(o); if (!o) { setFile(null); check.reset(); } };
  const valid = result ? validCount(result) : 0;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={cn("gap-0 p-0", MODAL_WIDTH_CLASS)}>
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={input} type="file" hidden accept={IMPORT_FILE_EXTENSION} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            <Button type="button" variant="outline" onClick={() => input.current?.click()}><FileSpreadsheet />{file ? "Đổi file" : "Chọn file Excel"}</Button>
            {file && <span className="min-w-0 truncate text-sm">{file.name}</span>}
            <Button type="button" variant="ghost" className="ml-auto" disabled={template.isPending} onClick={() => template.mutate()}><Download />Tải file mẫu</Button>
          </div>
          {duplicateLabels && Object.keys(duplicateLabels).length > 0 && (
            <RadioGroup value={duplicates} onValueChange={(v) => setDuplicates(v as TDuplicate)} className="flex flex-wrap gap-x-5 gap-y-2">
              {(Object.keys(duplicateLabels) as TDuplicate[]).map((mode) => (
                <Label key={mode} className="flex cursor-pointer items-center gap-2 text-sm font-normal"><RadioGroupItem value={mode} />{duplicateLabels[mode]}</Label>
              ))}
            </RadioGroup>
          )}
          {result && (
            <div className="space-y-2">
              <p className="text-sm">
                <span className="font-medium text-success">{valid.toLocaleString("vi-VN")} dòng hợp lệ</span>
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
          <Button type="button" variant={result ? "outline" : "default"} disabled={!file || check.isPending || applying} onClick={() => check.mutate({ file: file!, duplicates })}>
            {check.isPending ? <Loader2 className="animate-spin" /> : <FileCheck2 />}Kiểm tra file
          </Button>
          {result && valid > 0 && (
            <Button type="button" disabled={applying} onClick={() => onApply(result, () => close(false))}>
              {applying ? <Loader2 className="animate-spin" /> : <Check />}{applyLabel(result)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
