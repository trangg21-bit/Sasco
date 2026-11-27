import { api, HttpMethod } from "@/lib/admin-api";
import { downloadFile, uploadFile } from "@/lib/api-file";
import { toQuery, type Page } from "@/lib/paged";
import type { AssignLabelInput, ChangeStatusInput, GenerateRfidInput, GenerateRfidResult, LookupResult, RfidTag, UpdateRfidInput } from "@/types/rfid.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";
import type { ImportCheck } from "@/types/import.types";

const base = "/rfid";
const RfidImportRoute = { Check: `${base}/import`, Commit: `${base}/import/commit`, Template: `${base}/import-template` } as const;
export type RfidImportRow = { row: number; epc: string; skuCode: string };
type RfidImportResult = ImportCheck & { rows: RfidImportRow[] };

export interface RfidListParams {
  q?: unknown;
  status?: unknown;
  skuId?: unknown;
  warehouseId?: unknown;
  labelTemplateId?: unknown;
  /** "tênCột asc|desc" — lấy từ SearchRequest.sorting của CommonTable */
  sorting?: string;
  page?: number;
  pageSize?: number;
}

/** Các lời gọi API RFID (`/api/rfid`). Không chứa logic giao diện. */
export const rfidService = {
  importCheck: (file: File) => uploadFile<RfidImportResult>(RfidImportRoute.Check, file),
  importCommit: (rows: RfidImportRow[]) => api<{ assigned: number; skipped: number }>(RfidImportRoute.Commit, HttpMethod.Post, { rows }),
  downloadImportTemplate: () => downloadFile(RfidImportRoute.Template, "mau-import-rfid.xlsx"),
  list: (params: RfidListParams) => api<Page<RfidTag>>(`${base}${toQuery({ ...params })}`),
  lookup: (epcs: string[]) => api<LookupResult>(`${base}/lookup${toQuery({ epc: epcs.join(",") })}`),
  generate: (input: GenerateRfidInput) => api<GenerateRfidResult>(`${base}/generate`, HttpMethod.Post, input),
  update: (id: string, input: UpdateRfidInput) => api<RfidTag>(`${base}/${id}`, HttpMethod.Put, input),
  delete: (id: string) => api<{ success: boolean; id: string }>(`${base}/${id}`, HttpMethod.Delete),
  deleteBatch: (ids: string[]) => api<{ deleted: number }>(`${base}/batch-delete`, HttpMethod.Post, { ids }),
  changeStatus: (id: string, input: ChangeStatusInput) => api<RfidTag>(`${base}/${id}/status`, HttpMethod.Patch, input),
  assignLabelTemplate: (input: AssignLabelInput) => api<{ updated: number }>(`${base}/label-template`, HttpMethod.Put, input),
  /** Kho đang hoạt động mà người dùng được gán. */
  warehouses: () => api<AssignedWarehouse[]>(`${base}/warehouses`),
  /** Khu vực thuộc kho đang hoạt động. */
  areas: () => api<{ id: string; warehouseId: string; code: string; name: string }[]>(`${base}/areas`),
  /** Sản phẩm có SKU đang hoạt động, cho ô chọn sản phẩm khi gán RFID. */
  assignmentProducts: (q?: string) =>
    api<Page<{ id: string; code: string; name: string }>>(`${base}/products${toQuery({ q, pageSize: 50 })}`),
  /** SKU của một sản phẩm cụ thể đang hoạt động, cho ô chọn SKU khi gán RFID. */
  assignmentSkus: (productId: string, q?: string) =>
    api<Page<{ id: string; code: string; name: string }>>(`${base}/products/${productId}/skus${toQuery({ q, pageSize: 50 })}`),
  /** Gán khu vực / phân khu cho thẻ RFID. */
  assignLocations: (input: { warehouseId: string; receiptId?: string } & (
    { areaId: string; epcs: string[] } | { placements: { areaId: string; epcs: string[] }[] }
  )) =>
    api<{ assigned: number }>("/inventory-audits/locations", HttpMethod.Post, input),
};
