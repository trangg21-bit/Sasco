import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/admin-api";

type Message = string | { title: string; description?: string };

/**
 * useMutation + toast: thành công hiện thông báo, lỗi hiện thông báo lỗi của API.
 * Dùng cho mọi thao tác ghi (tạo, sửa, đổi trạng thái, xóa…) để các hộp thoại không lặp lại đoạn này.
 */
export function useApiMutation<TVars, TResult>(options: {
  mutationFn: (vars: TVars) => Promise<TResult>;
  success: Message | ((result: TResult, vars: TVars) => Message);
  onSuccess?: (result: TResult, vars: TVars) => void;
}) {
  return useMutation({
    mutationFn: options.mutationFn,
    onSuccess: (result, vars) => {
      const message = typeof options.success === "function" ? options.success(result, vars) : options.success;
      if (typeof message === "string") toast.success(message);
      else toast.success(message.title, message.description ? { description: message.description } : {});
      options.onSuccess?.(result, vars);
    },
    // Tiêu đề ngắn cố định + nội dung lỗi của API ở dòng mô tả, để thông báo dài vẫn gọn và dễ đọc.
    onError: (error) => toast.error("Không thể hoàn tất thao tác", { description: getErrorMessage(error) }),
  });
}
