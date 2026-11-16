import { CategoryAction, categoryPath } from "@/constants/category.constants";
import { api, HttpMethod } from "@/lib/admin-api";
import { toQuery, type Page } from "@/lib/paged";
import type { Category, CategoryInput, CategoryKind, CategoryOption } from "@/types/category.types";

export interface CategoryListParams {
  q?: unknown;
  active?: unknown;
  /** Chỉ dùng với nhóm hàng hóa */
  productTypeId?: unknown;
  /** "tênCột asc|desc" — lấy từ SearchRequest.sorting của CommonTable */
  sorting?: string;
  page?: number;
  pageSize?: number;
}

/** Các lời gọi API danh mục (`/api/categories/<kind>`), cùng một bộ cho cả loại, nhóm và đơn vị tính. */
export const categoryService = {
  list: (kind: CategoryKind, params: CategoryListParams) => api<Page<Category>>(`${categoryPath(kind)}${toQuery({ ...params })}`),
  create: (kind: CategoryKind, input: CategoryInput) => api<Category>(categoryPath(kind), HttpMethod.Post, input),
  update: (kind: CategoryKind, id: string, input: CategoryInput) => api<Category>(categoryPath(kind, id), HttpMethod.Put, input),
  setActive: (kind: CategoryKind, id: string, active: boolean) => api<Category>(categoryPath(kind, id, CategoryAction.Active), HttpMethod.Patch, { active }),
  remove: (kind: CategoryKind, id: string) => api<{ deleted: boolean }>(categoryPath(kind, id), HttpMethod.Delete),
  options: (kind: CategoryKind, params?: { productTypeId?: string; productGroupId?: string } | string) => {
    const q = typeof params === "string" ? { productTypeId: params } : params;
    return api<CategoryOption[]>(`${categoryPath(kind, undefined, CategoryAction.Options)}${toQuery(q ?? {})}`);
  },
};
