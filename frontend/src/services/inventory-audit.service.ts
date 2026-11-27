import { api, HttpMethod } from "@/lib/admin-api";
import { toQuery, type Page } from "@/lib/paged";
import { AuditApi, AuditAction } from "@/constants/inventory-audit.constants";
import type {
  AuditDetail,
  AuditOptions,
  AuditSession,
  CreateAuditInput,
} from "@/types/inventory-audit.types";

export const inventoryAuditService = {
  options: () => api<AuditOptions>(`${AuditApi.Root}/${AuditApi.Options}`),
  list: (params: Record<string, unknown>) =>
    api<Page<AuditSession>>(`${AuditApi.Root}${toQuery(params)}`),
  detail: (id: string) => api<AuditDetail>(`${AuditApi.Root}/${id}`),
  create: (input: CreateAuditInput) => api<{ id: string }>(AuditApi.Root, HttpMethod.Post, input),
  area: (input: { warehouseId: string; code: string; name: string }) =>
    api(`${AuditApi.Root}/${AuditApi.Areas}`, HttpMethod.Post, input),
  locations: (input: { warehouseId: string; areaId: string; epcs: string[] }) =>
    api(`${AuditApi.Root}/${AuditApi.Locations}`, HttpMethod.Post, input),
  action: (
    id: string,
    action: (typeof AuditAction)[keyof typeof AuditAction],
    data: unknown = {},
  ) => api(`${AuditApi.Root}/${id}/${action}`, HttpMethod.Post, data),
};
