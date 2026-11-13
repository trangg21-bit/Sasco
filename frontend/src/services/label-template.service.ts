import { api, HttpMethod } from "@/lib/admin-api";
import { toQuery, type Page } from "@/lib/paged";
import type { LabelTemplate, LabelTemplateInput } from "@/types/label-template.types";

const base = "/label-templates";

export interface LabelTemplateListParams {
  q?: unknown;
  active?: unknown;
  sorting?: string;
  page?: number;
  pageSize?: number;
}

/** Các lời gọi API mẫu tem (`/api/label-templates`). Không chứa logic giao diện. */
export const labelTemplateService = {
  list: (params: LabelTemplateListParams) => api<Page<LabelTemplate>>(`${base}${toQuery({ ...params })}`),
  create: (input: LabelTemplateInput) => api<LabelTemplate>(base, HttpMethod.Post, input),
  update: (id: string, input: LabelTemplateInput) => api<LabelTemplate>(`${base}/${id}`, HttpMethod.Put, input),
  setActive: (id: string, active: boolean) => api<LabelTemplate>(`${base}/${id}/active`, HttpMethod.Patch, { active }),
  setDefault: (id: string) => api<LabelTemplate>(`${base}/${id}/default`, HttpMethod.Put),
  remove: (id: string) => api<{ deleted: boolean }>(`${base}/${id}`, HttpMethod.Delete),
};
