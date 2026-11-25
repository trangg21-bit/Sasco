import { z } from "zod";
import { PosOrderStatus, PosPassengerType, PosPaymentMethod, PosPaymentStatus } from "../../../admin/keys";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";

const id = z.string().uuid();
const optText = z.string().trim().max(200).optional().nullish().transform(v => v || null);
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullish().transform(v => v || null);

export const createOrderSchema = z.object({
  warehouseId: id,
  passengerName: z.string().trim().min(1).max(200).optional().nullish().transform(v => v || null),
  passportNumber: z.string().trim().max(50).optional().nullish().transform(v => v || null),
  passportExpiry: optDate,
  nationality: optText,
  dateOfBirth: optDate,
  passengerType: z.enum([PosPassengerType.Departure, PosPassengerType.Transit, PosPassengerType.Arrival]).optional().nullish().transform(v => v || null),
  flightNumber: z.string().trim().max(20).optional().nullish().transform(v => v || null),
  flightDestination: optText,
}).strict();

export const scanEpcsSchema = z.object({
  epcs: z.array(z.string().trim().min(1).max(50)).min(1).max(500),
}).strict();

export const startPaymentSchema = z.object({
  method: z.enum([PosPaymentMethod.Qr, PosPaymentMethod.Card]),
}).strict();

export const simulatePaymentSchema = z.object({
  success: z.boolean(),
  failureReason: z.string().trim().max(200).optional().nullish().transform(v => v || null),
}).strict();

export const posOrderListQuery = z.object({
  q: optionalText(),
  warehouseId: z.string().uuid().optional(),
  status: z.enum([PosOrderStatus.Draft, PosOrderStatus.PendingPayment, PosOrderStatus.Paid, PosOrderStatus.Cancelled]).optional(),
  sorting: sortingQuery,
  ...pageQuery,
});

export const posPaymentListQuery = z.object({
  q: optionalText(),
  orderId: z.string().uuid().optional(),
  warehouseId: z.string().uuid().optional(),
  method: z.enum([PosPaymentMethod.Qr, PosPaymentMethod.Card]).optional(),
  status: z.enum([PosPaymentStatus.Pending, PosPaymentStatus.Success, PosPaymentStatus.Failed, PosPaymentStatus.Cancelled]).optional(),
  sorting: sortingQuery,
  ...pageQuery,
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ScanEpcsInput = z.infer<typeof scanEpcsSchema>;
export type StartPaymentInput = z.infer<typeof startPaymentSchema>;
export type SimulatePaymentInput = z.infer<typeof simulatePaymentSchema>;
export type PosOrderListQuery = z.infer<typeof posOrderListQuery>;
export type PosPaymentListQuery = z.infer<typeof posPaymentListQuery>;
