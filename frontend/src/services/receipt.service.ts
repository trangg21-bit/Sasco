import type { FilterValues } from "@/components/common";
import { ReceiptAction, ReceiptApi, ReceiptFile, ReceiptFilterKey, receiptPath } from "@/constants/receipt.constants";
import { api, HttpMethod } from "@/lib/admin-api";
import { downloadFile, uploadFile } from "@/lib/api-file";
import { toQuery, type Page } from "@/lib/paged";
import type { DuplicateMode, ImportResult, Receipt, ReceiptInput } from "@/types/receipt.types";

export interface ReceiptListParams {
  q?: unknown;
  status?: unknown;
  warehouseId?: unknown;
  dateFrom?: unknown;
  dateTo?: unknown;
  /** "tênCột asc|desc" — lấy từ SearchRequest.sorting của CommonTable */
  sorting?: string;
  page?: number;
  pageSize?: number;
}

/** Giá trị của FilterBar → tham số API (khoảng ngày `min…/max…` → `dateFrom/dateTo`). */
export function toReceiptListParams(filters: FilterValues): ReceiptListParams {
  return {
    q: filters[ReceiptFilterKey.Query],
    status: filters[ReceiptFilterKey.Status],
    warehouseId: filters[ReceiptFilterKey.Warehouse],
    dateFrom: filters[ReceiptFilterKey.ReceiptDateFrom],
    dateTo: filters[ReceiptFilterKey.ReceiptDateTo],
  };
}

/** Các lời gọi API phiếu nhập. Không chứa logic giao diện. */
export const receiptService = {
  list: (params: ReceiptListParams) => api<Page<Receipt>>(`${ReceiptApi.Base}${toQuery({ ...params })}`),
  get: (id: string) => api<Receipt>(receiptPath(id)),
  create: (input: ReceiptInput) => api<Receipt>(ReceiptApi.Base, HttpMethod.Post, input),
  update: (id: string, input: ReceiptInput) => api<Receipt>(receiptPath(id), HttpMethod.Put, input),
  remove: (id: string) => api<{ deleted: boolean }>(receiptPath(id), HttpMethod.Delete),
  complete: (id: string) => api<Receipt>(receiptPath(id, ReceiptAction.Complete), HttpMethod.Post),
  cancel: (id: string, reason: string) => api<Receipt>(receiptPath(id, ReceiptAction.Cancel), HttpMethod.Post, { reason }),
  reverse: (id: string, reason: string) => api<Receipt>(receiptPath(id, ReceiptAction.Reverse), HttpMethod.Post, { reason }),
  importLines: (file: File, duplicates: DuplicateMode) =>
    uploadFile<ImportResult>(`${ReceiptApi.ImportLines}${toQuery({ duplicates })}`, file),
  downloadImportTemplate: () => downloadFile(ReceiptApi.ImportTemplate, ReceiptFile.ImportTemplate),
  exportList: (params: ReceiptListParams) => downloadFile(`${ReceiptApi.Export}${toQuery({ ...params })}`, ReceiptFile.Export),
};
