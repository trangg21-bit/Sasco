import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LABEL_TEMPLATE_QUERY_KEY } from "@/constants/label-template.constants";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { RFID_QUERY_KEY, RFID_STATUS_LABEL } from "@/constants/rfid.constants";
import { rfidService } from "@/services/rfid.service";
import type { ChangeStatusInput, UpdateRfidInput } from "@/types/rfid.types";

/** Kho đang hoạt động mà người dùng được gán (cho ô chọn kho). */
export function useMyWarehouses(enabled = true) {
  return useQuery({ queryKey: [RFID_QUERY_KEY, "warehouses"], queryFn: rfidService.warehouses, enabled, staleTime: 5 * 60_000 });
}

/** Sau khi ghi, số RFID đang dùng của mẫu tem thay đổi nên làm mới cả danh sách mẫu tem. */
function useAfterWrite(onSuccess?: () => void) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: [LABEL_TEMPLATE_QUERY_KEY] });
    onSuccess?.();
  };
}

export function useGenerateRfid(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: rfidService.generate,
    success: (r) => ({ title: `Đã tạo ${r.quantity.toLocaleString("vi-VN")} RFID`, description: `Mã đầu tiên: ${r.items[0]?.epc ?? ""}` }),
    onSuccess: done,
  });
}

export function useChangeRfidStatus(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: ({ id, ...input }: { id: string } & ChangeStatusInput) => rfidService.changeStatus(id, input),
    success: (tag) => ({ title: `Đã chuyển RFID sang "${RFID_STATUS_LABEL[tag.status]}"`, description: tag.epc }),
    onSuccess: done,
  });
}

export function useAssignLabelTemplate(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: rfidService.assignLabelTemplate,
    success: (r) => `Đã cập nhật mẫu tem cho ${r.updated.toLocaleString("vi-VN")} RFID`,
    onSuccess: done,
  });
}

export function useUpdateRfid(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: ({ id, ...input }: { id: string } & UpdateRfidInput) => rfidService.update(id, input),
    success: (tag) => ({ title: "Đã cập nhật thông tin RFID", description: tag.epc }),
    onSuccess: done,
  });
}

export function useDeleteRfid(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (id: string) => rfidService.delete(id),
    success: () => "Đã xóa thẻ RFID thành công",
    onSuccess: done,
  });
}

export function useDeleteBatchRfid(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (ids: string[]) => rfidService.deleteBatch(ids),
    success: (r) => `Đã xóa ${r.deleted.toLocaleString("vi-VN")} thẻ RFID thành công`,
    onSuccess: done,
  });
}

/** Khu vực thuộc kho mà người dùng được gán. */
export function useMyAreas(enabled = true) {
  return useQuery({ queryKey: [RFID_QUERY_KEY, "areas"], queryFn: rfidService.areas, enabled, staleTime: 5 * 60_000 });
}

/** Gán vị trí quầy/kệ cho danh sách RFID. */
export function useAssignLocation(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: rfidService.assignLocations,
    success: (r) => `Đã xếp ${r.assigned.toLocaleString("vi-VN")} sản phẩm vào quầy/kệ`,
    onSuccess: done,
  });
}
