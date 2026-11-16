import { AuditEntity } from "../../../common/entities";

export const RfidStatus = { Created: "created", InStock: "in_stock", Sold: "sold", Lost: "lost", Void: "void" } as const;
export type RfidStatusValue = typeof RfidStatus[keyof typeof RfidStatus];

/** Các chuyển trạng thái được phép làm thủ công qua API (phiếu nhập / kiểm kê sẽ gọi cùng quy tắc này). */
export const RFID_TRANSITIONS: Record<RfidStatusValue, readonly RfidStatusValue[]> = {
  [RfidStatus.Created]: [RfidStatus.InStock, RfidStatus.Void],
  [RfidStatus.InStock]: [RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Lost]: [RfidStatus.InStock, RfidStatus.Void],
  [RfidStatus.Sold]: [],
  [RfidStatus.Void]: [],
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
