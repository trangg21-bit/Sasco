import { LabelElementType, type LabelElementTypeValue } from "@/types/label-template.types";

export const LABEL_ELEMENT_LABEL: Record<LabelElementTypeValue, string> = {
  [LabelElementType.Name]: "Tên hàng",
  [LabelElementType.Sku]: "Mã SKU",
  [LabelElementType.Price]: "Giá bán",
  [LabelElementType.Barcode]: "Mã vạch",
  [LabelElementType.Epc]: "Mã RFID (EPC)",
  [LabelElementType.Logo]: "Logo",
};

export const LABEL_ELEMENT_OPTIONS = Object.entries(LABEL_ELEMENT_LABEL).map(([value, label]) => ({ value, label }));

/** Bố cục gợi ý khi tạo mẫu mới (tem 50 × 30 mm). */
export const DEFAULT_LABEL_ELEMENTS = [
  { type: LabelElementType.Name, x: 2, y: 2, fontSize: 8, visible: true },
  { type: LabelElementType.Price, x: 2, y: 10, fontSize: 10, visible: true },
  { type: LabelElementType.Epc, x: 2, y: 22, fontSize: 6, visible: true },
];

export const LABEL_TEMPLATE_QUERY_KEY = "label-templates";
