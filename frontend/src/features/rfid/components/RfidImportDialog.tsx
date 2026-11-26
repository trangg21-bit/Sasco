import { ExcelImportDialog } from "@/components/app/ExcelImportDialog";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { rfidService } from "@/services/rfid.service";

export function RfidImportDialog({ open, onOpenChange, onDone }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const check = useApiMutation({
    mutationFn: ({ file }: { file: File }) => rfidService.importCheck(file),
    success: result => `Đã kiểm tra ${result.totalRows} dòng RFID`,
  });
  const template = useApiMutation({
    mutationFn: rfidService.downloadImportTemplate,
    success: "Đã tải file mẫu RFID",
  });
  const commit = useApiMutation({
    mutationFn: rfidService.importCommit,
    success: result => `Đã gán ${result.assigned} RFID`,
    onSuccess: onDone,
  });
  return (
    <ExcelImportDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Import RFID theo SKU"
      description="Mỗi dòng gồm một mã RFID và mã SKU đã có trong SASCO. Tải file mẫu, kiểm tra rồi xác nhận các dòng hợp lệ."
      defaultDuplicate={undefined}
      check={check}
      template={template}
      validCount={result => result.rows.length}
      applyLabel={result => `Gán ${result.rows.length} RFID`}
      applying={commit.isPending}
      onApply={(result, close) => commit.mutate(result.rows, { onSuccess: close })}
    />
  );
}
