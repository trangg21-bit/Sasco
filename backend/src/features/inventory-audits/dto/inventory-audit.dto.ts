import { z } from "zod";
import { InventoryAuditConfirmation, InventoryAuditDecision, InventoryAuditHandoverBasis, InventoryAuditMovementBucket, InventoryAuditReason, InventoryAuditEvidenceType } from "../inventory-audit.keys";

export const auditId = z.string().uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
export const auditListQuery = z.object({
  q: z.string().trim().max(100).optional(), warehouseId: auditId.optional(),
  areaId: auditId.optional(), shiftId: auditId.optional(),
  status: z.string().max(20).optional(), page: z.coerce.number().int().min(1).default(1),
  sorting: z.string().max(100).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type AuditListQuery = z.infer<typeof auditListQuery>;
const businessDate = z.string().date();
export const createAudit = z.object({ warehouseId: auditId, areaId: auditId.nullable().default(null), shiftId: auditId,
  businessDate, endDate: businessDate.optional(), giverId: auditId,
  receiverId: auditId, note: z.string().trim().max(1000).default("") }).strict()
  .refine(v => !v.endDate || (v.endDate >= v.businessDate &&
    Date.parse(v.endDate) - Date.parse(v.businessDate) <= 30 * 86400000), "Khoảng tạo lịch phải từ 1 đến 31 ngày.");
export const startScan = z.object({ deviceCode: text(100), restart: z.boolean().optional().default(false) }).strict();
export const scanReads = z.object({ runId: auditId, epcs: z.array(text(64).transform(s => s.toUpperCase())).min(1).max(500) }).strict();
export const completeScan = z.object({ runId: auditId, manualCount: z.number().int().min(0).nullable().default(null) }).strict();
export const resolveDifference = z.object({ discrepancyId: auditId, reasonCode: z.nativeEnum(InventoryAuditReason), reasonNote: z.string().trim().max(1000).default("") })
  .strict().refine(v => v.reasonCode !== InventoryAuditReason.Other || v.reasonNote.length > 0, "Cần mô tả nguyên nhân khác.");
export const addEvidence = z.object({ discrepancyId: auditId, sourceSystem: text(50), sourceType: z.nativeEnum(InventoryAuditEvidenceType),
  sourceId: text(100), occurredAt: z.string().datetime(), note: text(1000) }).strict();
export const requestAdjustment = z.object({ discrepancyId: auditId, reason: text(1000) }).strict();
export const reviewAdjustment = z.object({ adjustmentId: auditId, decision: z.nativeEnum(InventoryAuditDecision) }).strict();
const signaturePoint = z.tuple([z.number().int().min(0).max(1000), z.number().int().min(0).max(1000)]);
const handoverSignature = z.array(z.array(signaturePoint).min(2).max(400)).min(1).max(30)
  .refine(strokes => strokes.reduce((total, stroke) => total + stroke.length, 0) <= 400 &&
    strokes.some(stroke => stroke.some(([x, y]) => x !== stroke[0]![0] || y !== stroke[0]![1])), "Chữ ký không hợp lệ.");
export type HandoverSignature = z.infer<typeof handoverSignature>;
export const confirmAudit = z.object({ role: z.nativeEnum(InventoryAuditConfirmation), signature: handoverSignature.optional() }).strict();
export const closeAudit = z.object({ basis: z.nativeEnum(InventoryAuditHandoverBasis) }).strict();
export const cancelAudit = z.object({ reason: text(500) }).strict();
export const createArea = z.object({ warehouseId: auditId, code: text(30).transform(s => s.toUpperCase()), name: text(150) }).strict();
const locationAssignment = z.object({ areaId: auditId,
  epcs: z.array(text(64).transform(s => s.toUpperCase())).min(1).max(500) }).strict();
const locationTarget = { warehouseId: auditId, receiptId: auditId.optional() };
export const assignLocations = z.union([
  locationAssignment.extend(locationTarget).strict(),
  z.object({ ...locationTarget, placements: z.array(locationAssignment).min(1).max(500) }).strict()
    .superRefine(({ placements }, context) => {
      const epcs = placements.flatMap((placement) => placement.epcs);
      if (epcs.length > 500 || new Set(epcs).size !== epcs.length) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ["placements"],
          message: "Tối đa 500 EPC và mỗi EPC chỉ được xếp vào một kệ." });
      }
    }),
]);
export type AssignLocations = z.infer<typeof assignLocations>;
export const sourceEvent = z.object({ warehouseId: auditId, areaId: auditId.nullable().default(null), sourceSystem: text(50), sourceId: text(100),
  bucket: z.enum([InventoryAuditMovementBucket.Receipt, InventoryAuditMovementBucket.Return, InventoryAuditMovementBucket.Sale, InventoryAuditMovementBucket.Issue]),
  documentCode: text(100), effectiveAt: z.string().datetime(), counterCode: z.string().trim().max(100).nullable().default(null),
  epcs: z.array(text(64).transform(s => s.toUpperCase())).min(1).max(500),
}).strict();
export type CreateAudit = z.infer<typeof createAudit>;
export type SourceEvent = z.infer<typeof sourceEvent>;
