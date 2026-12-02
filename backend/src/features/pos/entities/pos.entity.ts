import { PosOrderStatus, PosPassengerType, PosPaymentMethod, PosPaymentStatus, PosPurchaseConditionRule, PosScanStatus } from "../../../admin/keys";
import type { RfidStatusValue } from "../../rfid/entities/rfid-tag.entity";
import type { PosCardRead } from "../dto/pos.dto";

export type PosOrderStatusValue = typeof PosOrderStatus[keyof typeof PosOrderStatus];
export type PosPaymentMethodValue = typeof PosPaymentMethod[keyof typeof PosPaymentMethod];
export type PosPaymentStatusValue = typeof PosPaymentStatus[keyof typeof PosPaymentStatus];
export type PosPassengerTypeValue = typeof PosPassengerType[keyof typeof PosPassengerType];

export interface PosPurchaseCondition {
  rule: typeof PosPurchaseConditionRule[keyof typeof PosPurchaseConditionRule];
  unlimitedQuantity: boolean;
  unlimitedValue: boolean;
  blocked: boolean;
  destination: string | null;
}

export interface ScannedEpcResult {
  epc: string;
  status: typeof PosScanStatus[keyof typeof PosScanStatus];
  reason?: string;
  skuId?: string;
  skuCode?: string;
  skuName?: string;
  unit?: string;
  unitPrice?: number;
  productImage?: string | null;
  tagId?: string;
  tagStatus?: RfidStatusValue;
  warehouseId?: string | null;
}

export interface SalesOrderRfidTagView {
  epc: string;
  status: RfidStatusValue;
  tagId: string;
}

export interface SalesOrderView {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  cashierId: string;
  cashierName: string;
  status: PosOrderStatusValue;
  currency: string;
  totalAmount: number;
  paidAt: Date | null;
  passengerName: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  nationality: string | null;
  dateOfBirth: string | null;
  passengerType: PosPassengerTypeValue | null;
  flightNumber: string | null;
  flightDestination: string | null;
  purchaseCondition: PosPurchaseCondition | null;
  sourceEventId: string | null;
  createdAt: Date;
  updatedAt: Date;
  lines: SalesOrderLineView[];
  payments: PaymentAttemptView[];
}

export interface SalesOrderLineView {
  id: string;
  orderId: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  unit: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  productImage?: string | null;
  epcs: string[];
  rfidTags: SalesOrderRfidTagView[];
}

export interface PaymentAttemptView {
  id: string;
  orderId: string;
  method: PosPaymentMethodValue;
  amount: number;
  status: PosPaymentStatusValue;
  referenceCode: string | null;
  failureReason: string | null;
  attemptedAt: Date;
  provider?: string | null;
  providerStatus?: number | null;
  providerOrderCode?: string | null;
  providerTransactionId?: string | null;
  qrCode?: string | null;
  paymentUrl?: string | null;
  qrExpiresAt?: Date | null;
  bankCode?: string | null;
  bankName?: string | null;
  paymentChannel?: string | null;
  accountMasked?: string | null;
  providerPaidAt?: Date | null;
  providerMeta?: Record<string, unknown> | null;
  cardRead?: PosCardRead | null;
}
