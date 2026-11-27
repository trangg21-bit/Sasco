import { api, HttpMethod } from "@/lib/admin-api";
import {
  LabelPrintApi,
  type LabelPrintInput,
  type LabelPrintJob,
  type LabelPrintSummary,
} from "@/types/label-print.types";

const path = (id: string, action?: string) =>
  `${LabelPrintApi.Base}/${id}${action ? `/${action}` : ""}`;
export const labelPrintService = {
  list: () => api<LabelPrintSummary[]>(LabelPrintApi.Base),
  get: (id: string) => api<LabelPrintJob>(path(id)),
  create: (input: LabelPrintInput) =>
    api<LabelPrintJob>(LabelPrintApi.Base, HttpMethod.Post, input),
  verify: (id: string, epc: string) =>
    api<LabelPrintJob>(path(id, LabelPrintApi.Verify), HttpMethod.Post, { epc }),
  print: (id: string) => api<LabelPrintJob>(path(id, LabelPrintApi.Print), HttpMethod.Post),
  replace: (id: string, input: { itemId: string; reason: string; epc?: string }) =>
    api<LabelPrintJob>(path(id, LabelPrintApi.Replace), HttpMethod.Post, input),
};
