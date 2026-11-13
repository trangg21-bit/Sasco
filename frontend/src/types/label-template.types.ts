export enum LabelElementType {
  Name = "name",
  Sku = "sku",
  Price = "price",
  Barcode = "barcode",
  Epc = "epc",
  Logo = "logo",
}

export interface LabelElement {
  type: LabelElementType;
  /** mm từ mép trái */
  x: number;
  /** mm từ mép trên */
  y: number;
  fontSize?: number | undefined;
  maxChars?: number | undefined;
  visible: boolean;
}
export interface LabelLayout {
  elements: LabelElement[];
}

/** Khớp `LabelTemplate` của backend (`GET /api/label-templates`). */
export interface LabelTemplate {
  id: string;
  code: string;
  name: string;
  description: string;
  widthMm: number;
  heightMm: number;
  layout: LabelLayout;
  isDefault: boolean;
  active: boolean;
  /** Số RFID đang gắn mẫu này */
  rfidCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Thân yêu cầu thêm mới / sửa mẫu tem. */
export interface LabelTemplateInput {
  code: string;
  name: string;
  description: string;
  widthMm: number;
  heightMm: number;
  layout: LabelLayout;
  isDefault: boolean;
  active: boolean;
}
