import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { MODAL_WIDTH_CLASS } from "@/components/common/layout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IMPORT_FILE_EXTENSION } from "@/constants/import.constants";
import { MAX_PRODUCT_IMPORT_ROWS } from "@/constants/product.constants";
import { useDownloadProductImportTemplate, useImportProducts } from "@/hooks/product.hooks";
import { cn } from "@/lib/utils";

export function ProductImportDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const template = useDownloadProductImportTemplate();
  const importing = useImportProducts(onDone);
  const result = importing.data;

  const close = () => {
    setFile(null);
    importing.reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !importing.isPending) close();
      }}
    >
      <DialogContent
        className={cn("flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0", MODAL_WIDTH_CLASS)}
      >
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-base">Import sản phẩm</DialogTitle>
          <DialogDescription>
            Dùng file mẫu Excel (tối đa {MAX_PRODUCT_IMPORT_ROWS.toLocaleString("vi-VN")} dòng).
            SASCO tự sinh SKU và bỏ qua mã sản phẩm đã tồn tại.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={input}
              type="file"
              hidden
              accept={IMPORT_FILE_EXTENSION}
              onChange={(event) => {
                const picked = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!picked) return;
                setFile(picked);
                importing.reset();
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={importing.isPending}
              onClick={() => input.current?.click()}
            >
              <FileSpreadsheet />
              {file ? "Đổi file" : "Chọn file Excel"}
            </Button>
            {file && <span className="min-w-0 truncate text-sm">{file.name}</span>}
            <Button
              type="button"
              variant="ghost"
              className="ml-auto"
              disabled={template.isPending}
              onClick={() => template.mutate()}
            >
              <Download />
              Tải file mẫu
            </Button>
          </div>
          {result && result.errors.length > 0 && (
            <div role="alert" className="space-y-2 text-sm">
              <p>
                Đã thêm {result.created} sản phẩm, bỏ qua {result.skipped} dòng. Sửa{" "}
                {result.errors.length} dòng lỗi rồi chọn lại file.
              </p>
              <ul className="list-disc space-y-1 pl-5 text-destructive">
                {result.errors.map(({ row, message }) => (
                  <li key={row}>
                    Dòng {row}: {message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogFooter className="shrink-0 items-center border-t border-border px-6 py-3">
          <Button
            type="button"
            disabled={!file || importing.isPending || !!result}
            onClick={() => {
              if (file)
                importing.mutate(file, {
                  onSuccess: ({ errors }) => {
                    if (errors.length === 0) close();
                  },
                });
            }}
          >
            {importing.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
            {importing.isPending ? "Đang import…" : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
