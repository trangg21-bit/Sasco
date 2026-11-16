import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ReceiptQueryKey } from "@/constants/receipt.constants";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { receiptService, type ReceiptListParams } from "@/services/receipt.service";
import type { DuplicateMode, Receipt, ReceiptInput } from "@/types/receipt.types";

/** Chi tiết phiếu (kèm các dòng). Chỉ gọi khi có `id`. */
export function useReceiptDetail(id: string | null) {
  return useQuery({
    queryKey: [ReceiptQueryKey.Detail, id],
    queryFn: () => receiptService.get(id!),
    enabled: id !== null,
  });
}

/** Sau mọi thao tác ghi: làm mới chi tiết đang mở rồi báo cho nơi dùng tải lại danh sách. */
function useAfterWrite(onSuccess?: () => void) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: [ReceiptQueryKey.Detail] });
    onSuccess?.();
  };
}

/** Lưu nháp: tạo mới (`receipt` là null) hoặc cập nhật phiếu Nháp. */
export function useSaveReceipt(receipt: Receipt | null, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (input: ReceiptInput) => (receipt ? receiptService.update(receipt.id, input) : receiptService.create(input)),
    success: (saved) => ({ title: receipt ? "Đã cập nhật phiếu nhập" : "Đã tạo phiếu nhập", description: saved.code }),
    onSuccess: done,
  });
}

/** Lưu rồi hoàn tất ngay (nhập kho). Hai bước gọi liên tiếp, nếu hoàn tất lỗi thì phiếu đã lưu vẫn là Nháp. */
export function useSaveAndCompleteReceipt(receipt: Receipt | null, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: async (input: ReceiptInput) => {
      const saved = receipt ? await receiptService.update(receipt.id, input) : await receiptService.create(input);
      return receiptService.complete(saved.id);
    },
    success: (completed) => ({ title: "Đã nhập kho theo phiếu", description: completed.code }),
    onSuccess: done,
  });
}

export function useCompleteReceipt(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (id: string) => receiptService.complete(id),
    success: (completed) => ({ title: "Đã nhập kho theo phiếu", description: completed.code }),
    onSuccess: done,
  });
}

export function useCancelReceipt(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (v: { id: string; reason: string }) => receiptService.cancel(v.id, v.reason),
    success: (cancelled) => ({ title: "Đã hủy phiếu nhập", description: cancelled.code }),
    onSuccess: done,
  });
}

/** Hủy phiếu đã hoàn tất: trừ lại tồn kho và vô hiệu RFID. */
export function useReverseReceipt(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (v: { id: string; reason: string }) => receiptService.reverse(v.id, v.reason),
    success: (reversed) => ({ title: "Đã hủy phiếu và trừ lại tồn kho", description: reversed.code }),
    onSuccess: done,
  });
}

export function useDeleteReceipt(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({ mutationFn: (id: string) => receiptService.remove(id), success: "Đã xóa phiếu nhập", onSuccess: done });
}

/** Kiểm tra file Excel danh sách sản phẩm (chưa ghi gì vào phiếu). */
export function useImportReceiptLines() {
  return useApiMutation({
    mutationFn: (v: { file: File; duplicates: DuplicateMode }) => receiptService.importLines(v.file, v.duplicates),
    success: (result) => `Đã đọc ${result.totalRows.toLocaleString("vi-VN")} dòng, ${result.lines.length.toLocaleString("vi-VN")} dòng hợp lệ`,
  });
}

export function useExportReceipts() {
  return useApiMutation({ mutationFn: (params: ReceiptListParams) => receiptService.exportList(params), success: "Đã xuất danh sách phiếu nhập" });
}

export function useDownloadReceiptImportTemplate() {
  return useApiMutation({ mutationFn: () => receiptService.downloadImportTemplate(), success: "Đã tải file mẫu" });
}
