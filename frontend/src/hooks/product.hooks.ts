import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PRODUCT_OPTIONS_STALE_MS, PRODUCT_STATUS_LABEL, ProductQueryKey } from "@/constants/product.constants";
import { SkuQueryKey } from "@/constants/sku.constants";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { productService, type ProductFilterParams } from "@/services/product.service";
import type { CategoryKind } from "@/types/category.types";
import type { ImportDuplicate, ImportProductInput, Product, ProductInput, ProductStatus, UpdateProductInput } from "@/types/product.types";

/** Danh mục đang dùng (loại, nhóm, đơn vị tính) cho form và bộ lọc sản phẩm. */
export function useProductCategoryOptions(kind: CategoryKind, enabled: boolean) {
  return useQuery({ queryKey: [ProductQueryKey.CategoryOptions, kind], queryFn: () => productService.categoryOptions(kind), enabled, staleTime: PRODUCT_OPTIONS_STALE_MS });
}

/** Số liệu của các thẻ KPI theo bộ lọc đang áp dụng. */
export function useProductSummary(params: ProductFilterParams, enabled: boolean) {
  return useQuery({ queryKey: [ProductQueryKey.Summary, params], queryFn: () => productService.summary(params), enabled });
}

/** Chi tiết một sản phẩm kèm danh sách SKU (`id` null = chưa mở). */
export function useProductDetail(id: string | null) {
  return useQuery({ queryKey: [ProductQueryKey.Detail, id], queryFn: () => productService.get(id!), enabled: id !== null });
}

/**
 * Sau khi ghi: thẻ KPI, chi tiết và danh sách SKU (số SKU, sản phẩm trong bộ lọc SKU) đã cũ nên tải lại;
 * rồi báo cho nơi dùng tải lại bảng.
 */
function useAfterWrite(onSuccess?: () => void) {
  const client = useQueryClient();
  return () => {
    for (const key of [ProductQueryKey.Summary, ProductQueryKey.Detail, SkuQueryKey.Products, SkuQueryKey.Options]) void client.invalidateQueries({ queryKey: [key] });
    onSuccess?.();
  };
}

const skuNote = (created: number) => (created > 0 ? { description: `Đã tạo ${created.toLocaleString("vi-VN")} SKU` } : {});

export function useCreateProduct(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (input: ProductInput) => productService.create(input),
    success: (product) => ({
      title: "Đã thêm sản phẩm",
      description: product.skuCount > 0 ? `${product.code} · ${product.skuCount.toLocaleString("vi-VN")} SKU` : product.code,
    }),
    onSuccess: done,
  });
}

export function useUpdateProduct(product: Product, onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (input: UpdateProductInput) => productService.update(product.id, input),
    success: { title: "Đã cập nhật sản phẩm", description: product.code },
    onSuccess: done,
  });
}

/** Kích hoạt / Ngừng bán từ danh sách hoặc chi tiết. */
export function useSetProductStatus(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (v: { product: Product; status: ProductStatus }) => productService.setStatus(v.product.id, v.status),
    success: (updated, v) => ({ title: `Đã chuyển sang "${PRODUCT_STATUS_LABEL[v.status]}"`, description: updated.code }),
    onSuccess: done,
  });
}

export function useDeleteProduct(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({ mutationFn: (id: string) => productService.remove(id), success: "Đã xóa sản phẩm", onSuccess: done });
}

/** Kiểm tra file Excel sản phẩm (chưa ghi gì). */
export function useImportProductsCheck() {
  return useApiMutation({
    mutationFn: (v: { file: File; duplicates: ImportDuplicate }) => productService.importCheck(v.file, v.duplicates),
    success: (result) => `Đã đọc ${result.totalRows.toLocaleString("vi-VN")} dòng, ${result.rows.length.toLocaleString("vi-VN")} dòng hợp lệ`,
  });
}

/** Ghi các dòng hợp lệ đã kiểm tra. */
export function useImportProductsCommit(onSuccess?: () => void) {
  const done = useAfterWrite(onSuccess);
  return useApiMutation({
    mutationFn: (rows: ImportProductInput[]) => productService.importCommit(rows),
    success: (r) => ({ title: `Đã thêm ${r.created.toLocaleString("vi-VN")} sản phẩm`, ...skuNote(r.skusCreated) }),
    onSuccess: done,
  });
}

export function useExportProducts() {
  return useApiMutation({ mutationFn: (params: ProductFilterParams) => productService.exportList(params), success: "Đã xuất danh sách sản phẩm" });
}

export function useDownloadProductImportTemplate() {
  return useApiMutation({ mutationFn: () => productService.downloadImportTemplate(), success: "Đã tải file mẫu" });
}
