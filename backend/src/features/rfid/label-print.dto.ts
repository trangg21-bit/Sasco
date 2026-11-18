import { z } from "zod";

export const LabelPrintRoute = { Base: "rfid/print-jobs", Verify: ":id/verify", Print: ":id/print-request", Replace: ":id/replace" } as const;
export const LabelPrintField = { Sku: "skuId", Quantity: "quantity", Price: "retailPrice", Template: "labelTemplateId", Epcs: "epcs" } as const;
export const physicalEpc = z.string().trim().toUpperCase().regex(/^(?:[0-9A-F]{4}){1,16}$/, "EPC phải là mã hex, theo từng 16 bit (4 ký tự).");
export const printJobSchema = z.object({
  skuId: z.string().uuid(), quantity: z.number().int().min(1).max(500),
  retailPrice: z.number().min(0).max(999999999999).optional(), labelTemplateId: z.string().uuid(),
  epcs: z.array(physicalEpc).max(500).optional(),
}).strict().superRefine((v, ctx) => {
  if (v.epcs && (v.epcs.length !== v.quantity || new Set(v.epcs).size !== v.epcs.length)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Số EPC phải bằng số tem và không trùng nhau." });
});
export const verifyLabelSchema = z.object({ epc: physicalEpc }).strict();
export const replaceLabelSchema = z.object({ itemId: z.string().uuid(), reason: z.string().trim().min(1).max(500), epc: physicalEpc.optional() }).strict();
