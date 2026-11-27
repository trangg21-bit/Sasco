import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { LABEL_TEMPLATE_QUERY_KEY } from "@/constants/label-template.constants";
import { labelTemplateService } from "@/services/label-template.service";
import type { LabelTemplate, LabelTemplateInput } from "@/types/label-template.types";

/** Mẫu tem đang hoạt động, dùng cho ô chọn ở các màn hình khác (tạo RFID, gán mẫu, bộ lọc). */
export function useActiveLabelTemplates(enabled: boolean) {
  return useQuery({
    queryKey: [LABEL_TEMPLATE_QUERY_KEY, "options"],
    queryFn: async () => (await labelTemplateService.list({ active: "true", pageSize: 100 })).items,
    enabled,
    staleTime: 60_000,
  });
}

/** Các thao tác ghi; mỗi hook tự làm mới danh sách tùy chọn mẫu tem rồi gọi `onSuccess` của nơi dùng. */
function useAfterWrite(onSuccess?: () => void) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: [LABEL_TEMPLATE_QUERY_KEY] });
    onSuccess?.();
  };
}

/** Thêm mới (không có `template`) hoặc cập nhật mẫu tem. */
export function useSaveLabelTemplate(template: LabelTemplate | null | undefined, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (input: LabelTemplateInput) => (template ? labelTemplateService.update(template.id, input) : labelTemplateService.create(input)),
    success: template ? "Đã cập nhật mẫu tem" : "Đã thêm mẫu tem",
    onSuccess: done,
  });
}

export function useSetLabelTemplateActive(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (v: { id: string; active: boolean }) => labelTemplateService.setActive(v.id, v.active),
    success: (_, v) => (v.active ? "Đã kích hoạt mẫu tem" : "Đã ngưng dùng mẫu tem"),
    onSuccess: done,
  });
}

export function useSetDefaultLabelTemplate(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({ mutationFn: (id: string) => labelTemplateService.setDefault(id), success: "Đã đặt làm mẫu mặc định", onSuccess: done });
}

export function useDeleteLabelTemplate(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({ mutationFn: (id: string) => labelTemplateService.remove(id), success: "Đã xóa mẫu tem", onSuccess: done });
}
