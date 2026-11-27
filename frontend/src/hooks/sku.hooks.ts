import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Option } from "@/components/common";
import { ProductQueryKey } from "@/constants/product.constants";
import { SKU_OPTIONS_STALE_MS, SkuOptionsRoute, SkuQueryKey } from "@/constants/sku.constants";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { skuService } from "@/services/sku.service";
import type { CategoryKind } from "@/types/category.types";
import type { Sku, UpdateSkuInput } from "@/types/sku.types";

/** Nhãn hiển thị của một SKU trong ô chọn. */
export const skuLabel = (sku: { code: string; name: string }) => `${sku.code} · ${sku.name}`;

/**
 * Hàm tìm SKU theo từ khóa cho `ComboSelect` / bộ lọc (`loadOptions`).
 * Mỗi tính năng truyền route của mình để backend kiểm tra đúng quyền.
 */
export const skuOptionsLoader = (route: SkuOptionsRoute, extra?: Record<string, unknown>) => async (search: string): Promise<Option[]> =>
  (await skuService.options(route, search, extra)).map((s) => ({ value: s.id, label: skuLabel(s) }));

/** Danh mục đang dùng (nhóm hàng hóa, đơn vị tính) cho form tạo SKU. */
export function useSkuCategoryOptions(kind: CategoryKind, enabled: boolean) {
  return useQuery({ queryKey: [SkuQueryKey.CategoryOptions, kind], queryFn: () => skuService.categoryOptions(kind), enabled, staleTime: SKU_OPTIONS_STALE_MS });
}

export function useSkuProducts(enabled: boolean) {
  return useQuery({ queryKey: [SkuQueryKey.Products], queryFn: skuService.products, enabled, staleTime: SKU_OPTIONS_STALE_MS });
}

/** Sau khi ghi: danh sách sản phẩm đổi và số SKU / chi tiết của sản phẩm cũ đi, báo cho nơi dùng tải lại danh sách. */
function useAfterWrite(onSuccess?: () => void) {
  const client = useQueryClient();
  return () => {
    for (const key of [SkuQueryKey.Products, ProductQueryKey.Summary, ProductQueryKey.Detail]) void client.invalidateQueries({ queryKey: [key] });
    onSuccess?.();
  };
}

export function useGenerateSkus(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: skuService.generate,
    success: (r) => ({
      title: `Đã tạo ${r.created.toLocaleString("vi-VN")} SKU`,
      ...(r.skipped > 0 ? { description: `${r.skipped.toLocaleString("vi-VN")} SKU đã có sẵn nên được giữ nguyên` } : {}),
    }),
    onSuccess: done,
  });
}

export function useUpdateSku(sku: Sku, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (input: UpdateSkuInput) => skuService.update(sku.id, input),
    success: { title: "Đã cập nhật SKU", description: sku.code },
    onSuccess: done,
  });
}

/** Ngưng dùng / kích hoạt nhanh từ danh sách (giữ nguyên tên và mã vạch). */
export function useSetSkuActive(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (v: { sku: Sku; active: boolean }) => skuService.update(v.sku.id, { name: v.sku.name, barcode: v.sku.barcode, active: v.active }),
    success: (updated) => ({ title: updated.active ? "Đã kích hoạt SKU" : "Đã ngưng dùng SKU", description: updated.code }),
    onSuccess: done,
  });
}

export function useDeleteSku(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({ mutationFn: (id: string) => skuService.remove(id), success: "Đã xóa SKU", onSuccess: done });
}
