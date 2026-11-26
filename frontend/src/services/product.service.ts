import type { FilterValues } from "@/components/common";
import { ProductAction, ProductApi, ProductFile, ProductFilterKey, productCategoryPath, productPath } from "@/constants/product.constants";
import { api, HttpMethod } from "@/lib/admin-api";
import { downloadFile, uploadFile } from "@/lib/api-file";
import { toQuery, type Page } from "@/lib/paged";
import type { CategoryKind, CategoryOption } from "@/types/category.types";
import type {
  ImportDuplicate, ImportProductInput, Product, ProductImportCommit, ProductImportResult, ProductInput, ProductStatus, ProductSummary, UpdateProductInput,
} from "@/types/product.types";

/** Bộ lọc dùng chung cho danh sách, thẻ KPI và xuất Excel. */
export interface ProductFilterParams {
  q?: unknown;
  productTypeId?: unknown;
  productGroupId?: unknown;
  unitId?: unknown;
  status?: unknown;
}

export interface ProductListParams extends ProductFilterParams {
  /** "tênCột asc|desc" — lấy từ SearchRequest.sorting của CommonTable */
  sorting?: string;
  page?: number;
  pageSize?: number;
}

/** Giá trị của FilterBar → tham số API. */
export function toProductFilterParams(filters: FilterValues): ProductFilterParams {
  return {
    q: filters[ProductFilterKey.Query],
    productTypeId: filters[ProductFilterKey.ProductType],
    productGroupId: filters[ProductFilterKey.ProductGroup],
    unitId: filters[ProductFilterKey.Unit],
    status: filters[ProductFilterKey.Status],
  };
}

/** Các lời gọi API sản phẩm. Không chứa logic giao diện. */
export const productService = {
  list: (params: ProductListParams) => api<Page<Product>>(`${ProductApi.Base}${toQuery({ ...params })}`),
  summary: (params: ProductFilterParams) => api<ProductSummary>(`${ProductApi.Summary}${toQuery({ ...params })}`),
  get: (id: string) => api<Product>(productPath(id)),
  create: (input: ProductInput) => api<Product>(ProductApi.Base, HttpMethod.Post, input),
  update: (id: string, input: UpdateProductInput) => api<Product>(productPath(id), HttpMethod.Put, input),
  setStatus: (id: string, status: ProductStatus) => api<Product>(productPath(id, ProductAction.Status), HttpMethod.Patch, { status }),
  remove: (id: string) => api<{ deleted: boolean }>(productPath(id), HttpMethod.Delete),
  /** Danh mục đang dùng cho form và bộ lọc sản phẩm. */
  categoryOptions: (kind: CategoryKind) => api<CategoryOption[]>(productCategoryPath(kind)),
  uploadImage: (file: File) => uploadFile<{ url: string }>(ProductApi.UploadImage, file),
  importCheck: (file: File, duplicates: ImportDuplicate) => uploadFile<ProductImportResult>(`${ProductApi.Import}${toQuery({ duplicates })}`, file),
  importCommit: (rows: ImportProductInput[]) => api<ProductImportCommit>(ProductApi.ImportCommit, HttpMethod.Post, { rows }),
  downloadImportTemplate: () => downloadFile(ProductApi.ImportTemplate, ProductFile.ImportTemplate),
  exportList: (params: ProductFilterParams) => downloadFile(`${ProductApi.Export}${toQuery({ ...params })}`, ProductFile.Export),
};
