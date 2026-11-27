import { SkuApi, SkuOptionsRoute, skuCategoryPath } from "@/constants/sku.constants";
import { api, HttpMethod } from "@/lib/admin-api";
import { toQuery, type Page } from "@/lib/paged";
import type { CategoryKind, CategoryOption } from "@/types/category.types";
import type { GenerateSkuInput, GenerateSkuResult, SkuProduct, Sku, SkuOption, UpdateSkuInput } from "@/types/sku.types";

export interface SkuListParams {
  q?: unknown;
  productId?: unknown;
  active?: unknown;
  /** "tênCột asc|desc" — lấy từ SearchRequest.sorting của CommonTable */
  sorting?: string;
  page?: number;
  pageSize?: number;
}

export interface SkuPricesInput {
  price?: number | null;
  costPrice?: number | null;
}

/** Các lời gọi API sản phẩm / SKU. Không chứa logic giao diện. */
export const skuService = {
  list: (params: SkuListParams) => api<Page<Sku>>(`${SkuApi.Base}${toQuery({ ...params })}`),
  products: () => api<SkuProduct[]>(SkuApi.Products),
  /** Danh mục đang dùng cho form tạo SKU. */
  categoryOptions: (kind: CategoryKind) => api<CategoryOption[]>(skuCategoryPath(kind)),
  generate: (input: GenerateSkuInput) => api<GenerateSkuResult>(SkuApi.Generate, HttpMethod.Post, input),
  update: (id: string, input: UpdateSkuInput) => api<Sku>(`${SkuApi.Base}/${id}`, HttpMethod.Put, input),
  updatePrice: (id: string, prices: SkuPricesInput | number | null) =>
    api<Sku>(`${SkuApi.Base}/${id}/price`, HttpMethod.Put, typeof prices === "object" && prices !== null ? prices : { price: prices }),
  remove: (id: string) => api<{ deleted: boolean }>(`${SkuApi.Base}/${id}`, HttpMethod.Delete),
  /** SKU đang hoạt động theo từ khóa, qua route của tính năng đang cần (RFID, phiếu nhập…). */
  options: (route: SkuOptionsRoute, q: string, extra?: Record<string, unknown>) => api<SkuOption[]>(`${route}${toQuery({ q, ...extra })}`),
};
