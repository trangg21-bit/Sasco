import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { RfidGateAlertLevel, RfidGateResolutionAction, RfidGateResolutionStatus, RfidGateStatus } from "../rfid-gate.keys";

const id = z.string().uuid("Mã định danh không hợp lệ");
const epc = z.string().trim().toUpperCase().regex(/^[0-9A-Z]{1,64}$/, "Mã RFID chỉ gồm chữ và số, tối đa 64 ký tự");

export const verifyGateEpcSchema = z.object({
  warehouseId: id,
  gateName: z.string().trim().min(1, "Vui lòng nhập tên cổng giám sát").max(100),
  epc,
  rawFrame: z.string().trim().max(255).optional(),
}).strict();

export const gateAlertListQuery = z.object({
  warehouseId: id.optional().or(z.literal("").transform(() => undefined)),
  gateName: optionalText(100),
  status: z.enum([
    RfidGateStatus.Unpaid,
    RfidGateStatus.Paid,
    RfidGateStatus.OtherStore,
    RfidGateStatus.Unknown,
    RfidGateStatus.Unverified,
  ]).optional().or(z.literal("").transform(() => undefined)),
  resolutionStatus: z.enum([
    RfidGateResolutionStatus.Open,
    RfidGateResolutionStatus.Acknowledged,
    RfidGateResolutionStatus.Resolved,
  ]).optional().or(z.literal("").transform(() => undefined)),
  q: optionalText(64),
  fromDate: z.string().optional().or(z.literal("").transform(() => undefined)),
  toDate: z.string().optional().or(z.literal("").transform(() => undefined)),
  sorting: sortingQuery,
  ...pageQuery,
});

export const resolveGateAlertSchema = z.object({
  resolutionStatus: z.enum([
    RfidGateResolutionStatus.Acknowledged,
    RfidGateResolutionStatus.Resolved,
  ]),
  resolutionAction: z.enum([
    RfidGateResolutionAction.Recovered,
    RfidGateResolutionAction.PaidAfter,
    RfidGateResolutionAction.FaultyTag,
    RfidGateResolutionAction.NearShelf,
    RfidGateResolutionAction.SuspectedLoss,
  ]).optional(),
  resolutionNote: z.string().trim().max(1000).optional(),
}).strict();

export const gateSnapshotQuery = z.object({
  epc: z.string().trim().optional(),
  warehouseId: id.optional().or(z.literal("").transform(() => undefined)),
  gateName: z.string().trim().optional(),
  time: z.string().trim().optional(),
  status: z.string().trim().optional(),
  cameraId: id.optional().or(z.literal("").transform(() => undefined)),
});

export type VerifyGateEpcInput = z.infer<typeof verifyGateEpcSchema>;
export type GateAlertListQuery = z.infer<typeof gateAlertListQuery>;
export type ResolveGateAlertInput = z.infer<typeof resolveGateAlertSchema>;
export type GateSnapshotQuery = z.infer<typeof gateSnapshotQuery>;
