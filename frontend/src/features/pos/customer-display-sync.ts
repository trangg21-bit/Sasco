import {
  CustomerDisplayCheckoutMode,
  CustomerDisplayLanguage,
  CustomerDisplayMessageType,
  CustomerDisplayStage,
  CustomerDisplaySyncKey,
  EpayBankNameByCode,
  EpayPaymentChannelLabel,
  EpayProviderStatus,
} from "@/constants/pos.constants";
import {
  AppRoute,
  PosOrderStatus,
  PosPaymentMethod,
  PosPaymentStatus,
  type PaymentAttemptView,
  type SalesOrderView,
} from "@/lib/admin-api";

export interface CustomerQrSession {
  attemptId: string;
  amount: number;
  qrData?: string | undefined;
  paymentUrl?: string | undefined;
  expiresAt?: string | undefined;
  providerStatus?: number | null | undefined;
}

export interface CustomerDisplaySnapshot {
  warehouseId: string | null;
  warehouseName?: string | null | undefined;
  orderId: string | null;
  order: SalesOrderView | null;
  checkoutMode: CustomerDisplayCheckoutMode;
  qrSession: CustomerQrSession | null;
  updatedAt: number;
}

export type CustomerDisplayChannelMessage =
  | { type: typeof CustomerDisplayMessageType.Snapshot; payload: CustomerDisplaySnapshot }
  | { type: typeof CustomerDisplayMessageType.RequestState; timestamp: number }
  | { type: typeof CustomerDisplayMessageType.Heartbeat; timestamp: number }
  | { type: typeof CustomerDisplayMessageType.Bye; timestamp: number };

export interface ResolvedCustomerDisplayState {
  stage: CustomerDisplayStage;
  activeAttempt: PaymentAttemptView | null;
  latestAttempt: PaymentAttemptView | null;
  qrPayload: CustomerQrSession | null;
}

export function createCustomerDisplayChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof window.BroadcastChannel !== "function") {
    return null;
  }
  try {
    return new window.BroadcastChannel(CustomerDisplaySyncKey.Channel);
  } catch {
    return null;
  }
}

export function readCustomerDisplaySnapshot(): CustomerDisplaySnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CustomerDisplaySyncKey.Storage);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomerDisplaySnapshot>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.updatedAt !== "number") {
      return null;
    }
    return {
      warehouseId: typeof parsed.warehouseId === "string" ? parsed.warehouseId : null,
      warehouseName: typeof parsed.warehouseName === "string" ? parsed.warehouseName : null,
      orderId: typeof parsed.orderId === "string" ? parsed.orderId : null,
      order: parsed.order ?? null,
      checkoutMode: parsed.checkoutMode ?? CustomerDisplayCheckoutMode.None,
      qrSession: parsed.qrSession ?? null,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function publishCustomerDisplaySnapshot(
  snapshot: CustomerDisplaySnapshot,
  channel?: BroadcastChannel | null,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CustomerDisplaySyncKey.Storage, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
  const msg: CustomerDisplayChannelMessage = {
    type: CustomerDisplayMessageType.Snapshot,
    payload: snapshot,
  };
  if (channel) {
    try {
      channel.postMessage(msg);
    } catch {
      // ignore closed channel
    }
    return;
  }
  const temp = createCustomerDisplayChannel();
  if (temp) {
    try {
      temp.postMessage(msg);
    } finally {
      temp.close();
    }
  }
}

export function postCustomerDisplaySignal(
  type:
    | typeof CustomerDisplayMessageType.RequestState
    | typeof CustomerDisplayMessageType.Heartbeat
    | typeof CustomerDisplayMessageType.Bye,
  channel?: BroadcastChannel | null,
): void {
  if (typeof window === "undefined") return;
  const msg: CustomerDisplayChannelMessage = { type, timestamp: Date.now() };
  if (channel) {
    try {
      channel.postMessage(msg);
    } catch {
      // ignore closed channel
    }
    return;
  }
  const temp = createCustomerDisplayChannel();
  if (temp) {
    try {
      temp.postMessage(msg);
    } finally {
      temp.close();
    }
  }
}

export function buildCustomerDisplayUrl(orderId?: string | null): string {
  if (!orderId) return AppRoute.PosCustomer;
  const params = new URLSearchParams({ orderId });
  return `${AppRoute.PosCustomer}?${params.toString()}`;
}

export function openCustomerDisplayWindow(): Window | null {
  if (typeof window === "undefined") return null;
  const win = window.open(AppRoute.PosCustomer, CustomerDisplaySyncKey.WindowName);
  win?.focus();
  return win;
}

export function resolveCustomerDisplayState(
  order: SalesOrderView | null,
  checkoutMode: CustomerDisplayCheckoutMode,
  qrSession: CustomerQrSession | null,
): ResolvedCustomerDisplayState {
  if (!order) {
    return {
      stage: CustomerDisplayStage.Welcome,
      activeAttempt: null,
      latestAttempt: null,
      qrPayload: null,
    };
  }

  const latestAttempt = order.payments[0] ?? null;
  const successAttempt = order.payments.find((p) => p.status === PosPaymentStatus.Success) ?? null;
  const pendingQrAttempt =
    order.payments.find(
      (p) => p.status === PosPaymentStatus.Pending && p.method === PosPaymentMethod.Qr,
    ) ?? null;
  const pendingCardAttempt =
    order.payments.find(
      (p) => p.status === PosPaymentStatus.Pending && p.method === PosPaymentMethod.Card,
    ) ?? null;

  if (order.status === PosOrderStatus.Paid) {
    return {
      stage: CustomerDisplayStage.Paid,
      activeAttempt: successAttempt ?? latestAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  if (order.status === PosOrderStatus.Cancelled) {
    return {
      stage: CustomerDisplayStage.Cancelled,
      activeAttempt: latestAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  const matchedQrAttempt = qrSession
    ? (order.payments.find((p) => p.id === qrSession.attemptId) ?? pendingQrAttempt)
    : pendingQrAttempt;

  const qrPayload: CustomerQrSession | null =
    qrSession &&
    matchedQrAttempt?.status !== PosPaymentStatus.Failed &&
    matchedQrAttempt?.status !== PosPaymentStatus.Cancelled
      ? {
          attemptId: qrSession.attemptId,
          amount: qrSession.amount,
          qrData: qrSession.qrData ?? matchedQrAttempt?.qrCode ?? undefined,
          paymentUrl: qrSession.paymentUrl ?? matchedQrAttempt?.paymentUrl ?? undefined,
          expiresAt: qrSession.expiresAt ?? matchedQrAttempt?.qrExpiresAt ?? undefined,
          providerStatus: matchedQrAttempt?.providerStatus ?? qrSession.providerStatus ?? null,
        }
      : pendingQrAttempt
        ? {
            attemptId: pendingQrAttempt.id,
            amount: pendingQrAttempt.amount,
            qrData: pendingQrAttempt.qrCode ?? undefined,
            paymentUrl: pendingQrAttempt.paymentUrl ?? undefined,
            expiresAt: pendingQrAttempt.qrExpiresAt ?? undefined,
            providerStatus: pendingQrAttempt.providerStatus ?? null,
          }
        : null;

  const isQrMode =
    checkoutMode === CustomerDisplayCheckoutMode.Qr ||
    (checkoutMode === CustomerDisplayCheckoutMode.None && pendingQrAttempt !== null);

  if (
    checkoutMode === CustomerDisplayCheckoutMode.Qr &&
    matchedQrAttempt &&
    (matchedQrAttempt.status === PosPaymentStatus.Failed ||
      matchedQrAttempt.status === PosPaymentStatus.Cancelled) &&
    !pendingQrAttempt
  ) {
    return {
      stage: CustomerDisplayStage.Failed,
      activeAttempt: matchedQrAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  if (isQrMode && qrPayload) {
    const providerStatus = qrPayload.providerStatus;
    if (
      providerStatus === EpayProviderStatus.Processing ||
      providerStatus === EpayProviderStatus.PartnerProcessing
    ) {
      return {
        stage: CustomerDisplayStage.QrProcessing,
        activeAttempt: matchedQrAttempt ?? pendingQrAttempt,
        latestAttempt,
        qrPayload,
      };
    }
    return {
      stage: CustomerDisplayStage.QrWaiting,
      activeAttempt: matchedQrAttempt ?? pendingQrAttempt,
      latestAttempt,
      qrPayload,
    };
  }

  if (
    checkoutMode === CustomerDisplayCheckoutMode.Card &&
    latestAttempt?.method === PosPaymentMethod.Card &&
    (latestAttempt.status === PosPaymentStatus.Failed ||
      latestAttempt.status === PosPaymentStatus.Cancelled) &&
    !pendingCardAttempt
  ) {
    return {
      stage: CustomerDisplayStage.Failed,
      activeAttempt: latestAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  if (
    checkoutMode === CustomerDisplayCheckoutMode.Card ||
    (checkoutMode === CustomerDisplayCheckoutMode.None && pendingCardAttempt !== null)
  ) {
    return {
      stage: CustomerDisplayStage.CardWaiting,
      activeAttempt: pendingCardAttempt ?? latestAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  if (checkoutMode === CustomerDisplayCheckoutMode.Select) {
    return {
      stage: CustomerDisplayStage.SelectMethod,
      activeAttempt: latestAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  if (
    checkoutMode === CustomerDisplayCheckoutMode.None &&
    !pendingQrAttempt &&
    !pendingCardAttempt &&
    latestAttempt &&
    (latestAttempt.status === PosPaymentStatus.Failed ||
      latestAttempt.status === PosPaymentStatus.Cancelled) &&
    new Date(latestAttempt.attemptedAt).getTime() >= new Date(order.updatedAt).getTime() - 2_000
  ) {
    return {
      stage: CustomerDisplayStage.Failed,
      activeAttempt: latestAttempt,
      latestAttempt,
      qrPayload: null,
    };
  }

  return {
    stage: CustomerDisplayStage.Order,
    activeAttempt: latestAttempt,
    latestAttempt,
    qrPayload: null,
  };
}

export interface ProviderDisplayInfo {
  bankDisplayName: string;
  bankCode: string | null;
  channelLabel: string;
  gatewayLabel: string;
  referenceCode: string | null;
  providerOrderCode: string | null;
  accountMasked: string | null;
  paidAt: string | null;
}

export function formatProviderDisplayInfo(
  attempt: PaymentAttemptView | null,
  lang: CustomerDisplayLanguage,
  orderPaidAt?: string | null,
): ProviderDisplayInfo {
  const isQr = !attempt || attempt.method === PosPaymentMethod.Qr;
  const rawBankCode = attempt?.bankCode?.trim().toUpperCase() || null;
  const mappedBankName = rawBankCode ? (EpayBankNameByCode[rawBankCode] ?? null) : null;
  const bankDisplayName =
    attempt?.bankName?.trim() ||
    mappedBankName ||
    (isQr
      ? lang === CustomerDisplayLanguage.En
        ? "Bank App / E-Wallet (EPAY)"
        : "Ngân hàng / Ví điện tử (EPAY)"
      : lang === CustomerDisplayLanguage.En
        ? "Bank Card (POS EDC)"
        : "Thẻ ngân hàng (POS EDC)");

  const rawChannel = attempt?.paymentChannel?.trim() || null;
  const mappedChannel = rawChannel
    ? (EpayPaymentChannelLabel[rawChannel.toUpperCase()]?.[lang] ?? rawChannel)
    : null;
  const channelLabel =
    mappedChannel ||
    (isQr
      ? lang === CustomerDisplayLanguage.En
        ? "QR Pay / Mobile Banking"
        : "QR Pay / Ví điện tử"
      : lang === CustomerDisplayLanguage.En
        ? "Chip / Contactless Card"
        : "Thẻ Chip / Contactless");

  const gatewayLabel =
    attempt?.provider === "epay" || isQr ? "EPAY Payment Gateway" : "POS EDC Terminal";

  return {
    bankDisplayName,
    bankCode: rawBankCode,
    channelLabel,
    gatewayLabel,
    referenceCode: attempt?.providerTransactionId || attempt?.referenceCode || null,
    providerOrderCode: attempt?.providerOrderCode || null,
    accountMasked: attempt?.accountMasked || null,
    paidAt: attempt?.providerPaidAt || orderPaidAt || attempt?.attemptedAt || null,
  };
}
