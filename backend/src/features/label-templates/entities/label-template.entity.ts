import { SoftDeleteEntity } from "../../../common/entities";

export const LabelElementType = { Name: "name", Sku: "sku", Price: "price", Barcode: "barcode", Epc: "epc", Logo: "logo" } as const;
export type LabelElementTypeValue = typeof LabelElementType[keyof typeof LabelElementType];

/** Một thành phần in trên tem; `x`, `y` tính bằng mm từ góc trên bên trái. */
export interface LabelElement {
  type: LabelElementTypeValue;
  x: number;
  y: number;
  fontSize?: number;
  maxChars?: number;
  visible: boolean;
}
export interface LabelLayout { elements: LabelElement[] }

/** Bảng `sasco.label_templates`. */
export class LabelTemplate extends SoftDeleteEntity {
  code!: string;
  name!: string;
  description!: string;
  widthMm!: number;
  heightMm!: number;
  layout!: LabelLayout;
  isDefault!: boolean;
  active!: boolean;
  /** Số RFID đang gắn mẫu này (chỉ có khi đọc từ danh sách/chi tiết) */
  rfidCount?: number;
}
