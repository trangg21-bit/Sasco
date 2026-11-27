import type { LabelTemplate } from "./label-template.types";
import type { RfidStatus } from "./rfid.types";

export const LabelPrintApi = {
  Base: "/rfid/print-jobs",
  Verify: "verify",
  Print: "print-request",
  Replace: "replace",
} as const;
export const LabelPrintKey = { Jobs: "label-print-jobs", Detail: "label-print-detail" } as const;
export const LabelPrintField = {
  Sku: "skuId",
  Quantity: "quantity",
  Price: "retailPrice",
  Template: "labelTemplateId",
  Epcs: "epcs",
} as const;
export const LabelPrintAction = {
  Create: "create",
  New: "new",
  Print: "print",
  Verify: "verify",
  Back: "back",
} as const;
export interface LabelPrintItem {
  id: string;
  epc: string;
  status: RfidStatus;
  verifiedAt: string | null;
  replacesId: string | null;
}
export interface LabelPrintJob {
  id: string;
  skuId: string;
  skuCode: string;
  productName: string;
  barcode: string;
  retailPrice: number;
  template: Pick<LabelTemplate, "id" | "name" | "widthMm" | "heightMm" | "layout">;
  items: LabelPrintItem[];
  createdAt: string;
  printRequestedAt: string | null;
}
export interface LabelPrintSummary {
  id: string;
  skuCode: string;
  productName: string;
  quantity: number;
  verified: number;
  createdAt: string;
}
export interface LabelPrintInput {
  skuId: string;
  quantity: number;
  retailPrice?: number;
  labelTemplateId: string;
  epcs?: string[];
}
