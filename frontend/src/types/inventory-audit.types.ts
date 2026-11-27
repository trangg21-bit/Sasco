import {
  AuditStatus,
  AuditRead,
  AuditDifferenceKind,
  AuditDifferenceStatus,
  AuditAdjustment,
  AuditBasis,
  AuditReason,
  AuditSnapshot,
} from "@/constants/inventory-audit.constants";
type Value<T> = T[keyof T];
export type HandoverSignaturePoint = [number, number];
export type HandoverSignature = HandoverSignaturePoint[][];

export interface AuditSession {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  areaId: string | null;
  areaName: string | null;
  shiftId: string;
  shiftName: string;
  businessDate: string;
  startedAt: string | null;
  openedAt?: string | null;
  cutoffAt: string | null;
  snapshotAt: string | null;
  openingSource: string | null;
  previousAuditId: string | null;
  selectedRunId: string | null;
  status: Value<typeof AuditStatus>;
  giverId: string;
  giverName: string;
  receiverId: string;
  receiverName: string;
  giverConfirmedAt: string | null;
  receiverConfirmedAt: string | null;
  giverSignature?: HandoverSignature | null;
  receiverSignature?: HandoverSignature | null;
  handoverBasis: Value<typeof AuditBasis> | null;
  countedAt: string | null;
  closedAt: string | null;
  note: string;
}
export interface AuditLine {
  id: string;
  skuId: string;
  skuCode: string;
  productName: string;
  groupName: string;
  unitName: string;
  openingQuantity: number;
  receiptQuantity: number;
  returnQuantity: number;
  soldQuantity: number;
  issueQuantity: number;
  adjustmentQuantity: number;
  expectedQuantity: number;
  actualQuantity: number | null;
  differenceQuantity: number | null;
  handoverQuantity: number | null;
}
export interface AuditTag {
  id: string;
  skuId: string;
  tagId: string;
  epc: string;
  snapshotKind: Value<typeof AuditSnapshot>;
  lastSeenAt: string | null;
  lastSeenLocation: string | null;
  lastSeenDevice: string | null;
}
export interface AuditMovement {
  id: string;
  skuId: string;
  bucket: string;
  documentCode: string;
  quantityChange: number;
  effectiveAt: string;
  counterCode: string | null;
  operatorName: string | null;
  sourceId: string;
  sourceSystem: string;
}
export interface AuditMovementTag {
  id: string;
  movementSnapshotId: string;
  skuId: string;
  epc: string;
}
export interface AuditRun {
  id: string;
  runNo: number;
  status: string;
  deviceCode: string;
  startedAt: string;
  finishedAt: string | null;
  manualCount: number | null;
}
export interface AuditReadRow {
  id: string;
  runId: string;
  epc: string;
  skuId: string | null;
  classification: Value<typeof AuditRead>;
  readCount: number;
  saleId?: string | null;
  firstReadAt: string;
  lastReadAt: string;
  warehouseName?: string | null;
  areaName?: string | null;
  skuName?: string | null;
  skuCode?: string | null;
  productName?: string | null;
}
export interface AuditDifference {
  id: string;
  runId: string;
  epc: string;
  skuId: string | null;
  kind: Value<typeof AuditDifferenceKind>;
  status: Value<typeof AuditDifferenceStatus>;
  reasonCode: Value<typeof AuditReason> | null;
  reasonNote: string;
  lastSeenAt: string | null;
  lastSeenLocation: string | null;
  lastSeenDevice: string | null;
  warehouseName?: string | null;
  areaName?: string | null;
  skuName?: string | null;
  skuCode?: string | null;
  productName?: string | null;
}
export interface AuditAdjustmentRow {
  id: string;
  discrepancyId: string;
  quantityChange: number;
  status: Value<typeof AuditAdjustment>;
  reason: string;
  reviewedAt: string | null;
  appliedAt: string | null;
}
export interface AuditEvidenceRow {
  id: string;
  discrepancyId: string;
  sourceSystem: string;
  sourceType: string;
  sourceId: string;
  occurredAt: string;
  details: { note?: string };
}
export interface AuditEvent {
  id: string;
  eventType: string;
  createdAt: string;
  createdBy: string;
  actorName: string;
}
export interface AuditSalesSummary {
  orderCount: number;
  itemCount: number;
  revenue: number;
}
export interface AuditDetail {
  audit: AuditSession;
  lines: AuditLine[];
  tags: AuditTag[];
  movements: AuditMovement[];
  movementTags: AuditMovementTag[];
  runs: AuditRun[];
  reads: AuditReadRow[];
  differences: AuditDifference[];
  adjustments: AuditAdjustmentRow[];
  evidence: AuditEvidenceRow[];
  events: AuditEvent[];
  salesSummary?: AuditSalesSummary;
}
export interface AuditOptions {
  warehouses: { id: string; code: string; name: string }[];
  areas: { id: string; warehouseId: string; code: string; name: string }[];
  shifts: { id: string; code: string; name: string }[];
  users: { id: string; name: string; warehouseIds: string[] }[];
}
export interface CreateAuditInput {
  businessDate: string;
  endDate?: string;
  giverId: string;
  warehouseId: string;
  areaId: string | null;
  shiftId: string;
  receiverId: string;
  note: string;
}
