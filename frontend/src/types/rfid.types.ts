export enum RfidStatus {
  Created = "created",
  InStock = "in_stock",
  OnShelf = "on_shelf",
  Sold = "sold",
  Lost = "lost",
  Void = "void",
}

/** Khớp `RfidTagView` của backend (`GET /api/rfid`). */
export interface RfidTag {
  productGroupId?: string | null;
  productGroupName?: string | null;
  id: string;
  epc: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  productName: string;
  unit: string;
  status: RfidStatus;
  warehouseId: string | null;
  warehouseName: string | null;
  areaId: string | null;
  areaName: string | null;
  areaCode: string | null;
  receiptLineId: string | null;
  labelTemplateId: string | null;
  labelTemplateName: string | null;
  stockedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GenerateRfidInput {
  skuId?: string;
  epc?: string;
  quantity?: number;
  epcs?: string[];
  labelTemplateId?: string;
}
export interface GenerateRfidResult {
  skuId?: string | null;
  quantity: number;
  labelTemplateId: string | null;
  items: { id: string; epc: string }[];
}

export interface ChangeStatusInput {
  status: RfidStatus;
  warehouseId?: string;
  reason?: string;
}

export type AssignLabelInput = { labelTemplateId: string | null } & ({ rfidIds: string[] } | { skuId: string });

export interface UpdateRfidInput {
  epc?: string;
  skuId?: string;
  labelTemplateId?: string | null;
  status?: RfidStatus;
  warehouseId?: string | null;
  voidReason?: string | null;
}

export interface LookupResult {
  items: RfidTag[];
  notFound: string[];
}
