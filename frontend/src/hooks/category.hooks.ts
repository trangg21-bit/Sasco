import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CATEGORY_OPTIONS_STALE_MS, CATEGORY_TEXT, CategoryQueryKey } from "@/constants/category.constants";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { categoryService } from "@/services/category.service";
import type { Category, CategoryInput, CategoryKind } from "@/types/category.types";

/** Danh mục đang dùng cho ô chọn (vd. loại hàng hóa khi tạo nhóm). */
export function useCategoryOptions(kind: CategoryKind, enabled: boolean) {
  return useQuery({
    queryKey: [CategoryQueryKey.Options, kind],
    queryFn: () => categoryService.options(kind),
    enabled,
    staleTime: CATEGORY_OPTIONS_STALE_MS,
  });
}

/** Sau khi ghi: các ô chọn danh mục (ở mọi màn hình) cần tải lại rồi báo cho nơi dùng tải lại danh sách. */
function useAfterWrite(onSuccess?: () => void) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: [CategoryQueryKey.Options] });
    onSuccess?.();
  };
}

/** Thêm mới (`category` là null) hoặc cập nhật một mục danh mục. */
export function useSaveCategory(kind: CategoryKind, category: Category | null, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  const singular = CATEGORY_TEXT[kind].singular;
  return useApiMutation({
    mutationFn: (input: CategoryInput) => (category ? categoryService.update(kind, category.id, input) : categoryService.create(kind, input)),
    success: (saved) => ({ title: category ? `Đã cập nhật ${singular}` : `Đã thêm ${singular}`, description: saved.code }),
    onSuccess: done,
  });
}

export function useSetCategoryActive(kind: CategoryKind, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (v: { id: string; active: boolean }) => categoryService.setActive(kind, v.id, v.active),
    success: (saved) => ({ title: saved.active ? `Đã kích hoạt ${CATEGORY_TEXT[kind].singular}` : `Đã ngưng dùng ${CATEGORY_TEXT[kind].singular}`, description: saved.code }),
    onSuccess: done,
  });
}

export function useDeleteCategory(kind: CategoryKind, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (id: string) => categoryService.remove(kind, id),
    success: `Đã xóa ${CATEGORY_TEXT[kind].singular}`,
    onSuccess: done,
  });
}
