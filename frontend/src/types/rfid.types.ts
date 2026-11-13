export const RfidStatus = { Created: "created", InStock: "in_stock", Sold: "sold", Lost: "lost", Void: "void" } as const;
export type RfidStatusValue = (typeof RfidStatus)[keyof typeof RfidStatus];

/** Khớp `RfidTagView` của backend (`GET /api/rfid`). */
export interface RfidTag {
  id: string;
  epc: string;
  skuId: string;
  status: RfidStatusValue;
  warehouseId: string | null;
  warehouseName: string | null;
  receiptLineId: string | null;
  labelTemplateId: string | null;
  labelTemplateName: string | null;
  stockedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MyWarehouse {
  id: string;
  code: string;
  name: string;
}

export interface GenerateRfidInput {
  skuId: string;
  quantity: number;
  labelTemplateId?: string;
}
export interface GenerateRfidResult {
  skuId: string;
  quantity: number;
  labelTemplateId: string | null;
  items: { id: string; epc: string }[];
}

export interface ChangeStatusInput {
  status: RfidStatusValue;
  warehouseId?: string;
  reason?: string;
}

export type AssignLabelInput = { labelTemplateId: string | null } & ({ rfidIds: string[] } | { skuId: string });

export interface LookupResult {
  items: RfidTag[];
  notFound: string[];
}
