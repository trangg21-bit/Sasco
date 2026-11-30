import { AuditEntity } from "../../../common/entities";

export const RfidStatus = { Created: "created", InStock: "in_stock", OnShelf: "on_shelf", Sold: "sold", Lost: "lost", Void: "void" } as const;
export type RfidStatusValue = typeof RfidStatus[keyof typeof RfidStatus];

/** Các chuyển trạng thái được phép làm thủ công qua API: gồm 6 trạng thái. */
export const RFID_TRANSITIONS: Record<RfidStatusValue, readonly RfidStatusValue[]> = {
  [RfidStatus.Created]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.InStock]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.OnShelf]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Lost]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Sold]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Void]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
};

/** Bảng `sasco.rfid_tags`. */
export class RfidTag extends AuditEntity {
  /** Mã RFID, 24 ký tự hex in hoa, duy nhất toàn hệ thống */
  epc!: string;
  skuId!: string;
  status!: RfidStatusValue;
  /** Chỉ có giá trị khi `status = in_stock` */
  warehouseId!: string | null;
  receiptLineId!: string | null;
  labelTemplateId!: string | null;
  stockedAt!: Date | null;
  voidReason!: string | null;
}

/** RFID kèm tên kho và tên mẫu tem, dùng cho danh sách / chi tiết / tra cứu. */
export interface RfidTagView extends RfidTag {
  productGroupId: string | null;
  productGroupName: string | null;
  skuCode: string;
  skuName: string;
  productName: string;
  unit: string;
  warehouseName: string | null;
  areaId: string | null;
  areaName: string | null;
  areaCode: string | null;
  labelTemplateName: string | null;
}
