export const EpayProviderStatus = {
  Unpaid: 0,
  Paid: 1,
  Failed: 2,
  Processing: 3,
  Cancelled: 4,
  PartnerProcessing: 5,
} as const;
export type EpayProviderStatus = (typeof EpayProviderStatus)[keyof typeof EpayProviderStatus];

export const CustomerDisplayStage = {
  Welcome: "welcome",
  Order: "order",
  SelectMethod: "select",
  QrWaiting: "qr_waiting",
  QrProcessing: "qr_processing",
  CardWaiting: "card_waiting",
  Paid: "paid",
  Failed: "failed",
  Cancelled: "cancelled",
} as const;
export type CustomerDisplayStage = (typeof CustomerDisplayStage)[keyof typeof CustomerDisplayStage];

export const CustomerDisplayCheckoutMode = {
  None: "none",
  Select: "select",
  Qr: "qr",
  Card: "card",
} as const;
export type CustomerDisplayCheckoutMode =
  (typeof CustomerDisplayCheckoutMode)[keyof typeof CustomerDisplayCheckoutMode];

export const CustomerDisplayLanguage = {
  Vi: "vi",
  En: "en",
} as const;
export type CustomerDisplayLanguage =
  (typeof CustomerDisplayLanguage)[keyof typeof CustomerDisplayLanguage];

export const CustomerDisplaySyncKey = {
  Channel: "sasco:pos:customer-display",
  Storage: "sasco:pos:customer-display-state",
  WindowName: "sasco-pos-customer-display",
} as const;

export const CustomerDisplayMessageType = {
  Snapshot: "snapshot",
  RequestState: "request_state",
  Heartbeat: "heartbeat",
  Bye: "bye",
} as const;

export const EpayPaymentChannelLabel: Record<string, { vi: string; en: string }> = {
  "04": { vi: "Mobile Banking QR (EPAY)", en: "Mobile Banking QR (EPAY)" },
  "03": { vi: "POS Counter (EPAY)", en: "POS Counter (EPAY)" },
  QR: { vi: "Thanh toán QR (EPAY)", en: "QR Payment (EPAY)" },
  EWALLET: { vi: "Ví điện tử (EPAY)", en: "E-Wallet (EPAY)" },
  CARD: { vi: "Thẻ ngân hàng", en: "Bank Card" },
};

export const EpayBankNameByCode: Record<string, string> = {
  VCB: "Vietcombank",
  TCB: "Techcombank",
  MB: "MB Bank",
  MBB: "MB Bank",
  BIDV: "BIDV",
  ICB: "VietinBank",
  CTG: "VietinBank",
  VTB: "VietinBank",
  ACB: "ACB",
  VPB: "VPBank",
  TPB: "TPBank",
  STB: "Sacombank",
  VIB: "VIB",
  SHB: "SHB",
  HDB: "HDBank",
  OCB: "OCB",
  MSB: "MSB",
  EIB: "Eximbank",
  LPB: "LPBank",
  VBA: "Agribank",
  NAB: "Nam A Bank",
  SEAB: "SeABank",
  SCB: "SCB",
  MOMO: "Ví MoMo",
  ZALOPAY: "Ví ZaloPay",
  VNPAY: "VNPAY-QR",
  VNPAYQR: "VNPAY-QR",
  VIETTELPAY: "Viettel Money",
  VTMONEY: "Viettel Money",
  SHOPEEPAY: "ShopeePay",
  NAPAS: "Napas 247",
  EPAY: "Cổng thanh toán EPAY",
};
