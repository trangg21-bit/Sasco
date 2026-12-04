import { z } from "zod";
import { PosCardEntryMode, PosOrderStatus, PosPassengerType, PosPaymentMethod, PosPaymentStatus } from "../../../admin/keys";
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

export const posCardReadSchema = z.object({
  entryMode: z.enum([PosCardEntryMode.Tap, PosCardEntryMode.Chip, PosCardEntryMode.Swipe]),
  aid: z.string().regex(/^(?:[A-Fa-f0-9]{2}){5,16}$/)
    .refine(v => !/^[0-9]{12,19}$/.test(v), "Không nhận số thẻ trong AID")
    .transform(v => v.toUpperCase()).optional(),
  maskedPan: z.string().regex(/^\*{4} \*{4} \*{4} [0-9]{4}$/).optional(),
  label: z.string().trim().max(32)
    .refine(v => !/[0-9]{5,}/.test(v) && v.replace(/[^0-9]/g, "").length < 12, "Không nhận số thẻ trong nhãn ứng dụng").optional(),
}).strict().superRefine((value, ctx) => {
  if (value.entryMode !== PosCardEntryMode.Swipe && !value.aid)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["aid"], message: "Tap/chip cần AID đã đọc được" });
});

export const simulatePaymentSchema = z.object({
  success: z.boolean(),
  failureReason: z.string().trim().max(200).optional().nullish().transform(v => v || null),
  cardRead: posCardReadSchema.optional(),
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
export type PosCardRead = z.infer<typeof posCardReadSchema>;
export type PosOrderListQuery = z.infer<typeof posOrderListQuery>;
export type PosPaymentListQuery = z.infer<typeof posPaymentListQuery>;
