import type { FormField, FormValues } from "@/components/common";
import { ATTRIBUTE_VALUE_SEPARATOR, AttributeField, MAX_ATTRIBUTES, MAX_ATTRIBUTE_VALUES, MAX_SKU_VARIANTS } from "@/constants/sku.constants";
import type { ProductAttribute } from "@/types/sku.types";

/** "S, M, L" → ["S", "M", "L"] (bỏ khoảng trắng và giá trị rỗng). */
const splitValues = (text: unknown): string[] =>
  String(text).split(ATTRIBUTE_VALUE_SEPARATOR).map((v) => v.trim()).filter((v) => v !== "");

/** Các dòng của bảng đặc tính trong form → danh sách đặc tính gửi API. */
export const attributesOf = (rows: FormValues[]): ProductAttribute[] =>
  rows.map((r) => {
    const rawPrice = r[AttributeField.Price];
    const price = rawPrice !== "" && rawPrice != null && !Number.isNaN(Number(rawPrice)) ? Number(rawPrice) : null;
    return {
      name: String(r[AttributeField.Name]),
      values: splitValues(r[AttributeField.Values]),
      ...(price != null ? { price } : {}),
    };
  });

/** Danh sách đặc tính từ API → các dòng của bảng đặc tính trong form. */
export const attributeRows = (attributes: ProductAttribute[]): FormValues[] =>
  attributes.map((a) => ({
    [AttributeField.Name]: a.name,
    [AttributeField.Values]: a.values.join(`${ATTRIBUTE_VALUE_SEPARATOR} `),
    [AttributeField.Price]: a.price != null ? a.price : "",
  }));

/** Kiểm tra đặc tính ở client để báo lỗi sớm (backend kiểm tra lại các quy tắc này). */
function checkAttributes(value: unknown, required = false): string | null {
  const attributes = attributesOf(value as FormValues[]);
  if (required && attributes.length === 0) {
    return "Vui lòng thêm ít nhất một đặc tính sản phẩm";
  }

  // Nhóm các giá trị theo từng tên đặc tính (không phân biệt hoa thường)
  const valuesByAttr = new Map<string, { originalName: string; seenValues: Set<string> }>();

  for (const a of attributes) {
    const rawName = a.name.trim();
    if (!rawName) {
      if (required) return "Vui lòng nhập tên đặc tính";
      continue;
    }
    const normName = rawName.toLowerCase();

    let entry = valuesByAttr.get(normName);
    if (!entry) {
      entry = { originalName: a.name, seenValues: new Set<string>() };
      valuesByAttr.set(normName, entry);
    }

    if (a.values.length === 0) return `Đặc tính "${a.name}" cần ít nhất một giá trị`;
    if (a.values.length > MAX_ATTRIBUTE_VALUES) return `Đặc tính "${a.name}" tối đa ${MAX_ATTRIBUTE_VALUES} giá trị`;

    for (const val of a.values) {
      const normVal = val.trim().toLowerCase();
      if (!normVal) continue;
      if (entry.seenValues.has(normVal)) {
        return `Giá trị "${val.trim()}" của đặc tính "${entry.originalName}" bị trùng lặp`;
      }
      entry.seenValues.add(normVal);
    }

    if (a.price !== null && a.price !== undefined && (a.price <= 0 || !Number.isInteger(a.price))) {
      return `Đặc tính "${a.name}": Giá bán phải là số nguyên dương (> 0)`;
    }
  }

  const total = Array.from(valuesByAttr.values()).reduce((n, entry) => n * (entry.seenValues.size || 1), 1);
  return total > MAX_SKU_VARIANTS ? `Tổ hợp tạo ra ${total} SKU, tối đa ${MAX_SKU_VARIANTS} SKU mỗi lần` : null;
}

/** Field "Đặc tính sản phẩm" dùng chung cho form tạo SKU và form sản phẩm. */
export const attributesFormField = (key: string, opts?: { required?: boolean }): FormField => ({
  key,
  type: "array",
  label: "Đặc tính sản phẩm",
  required: opts?.required ?? false,
  validation: {
    custom: (v) => checkAttributes(v, opts?.required ?? false),
  },
  arrayConfig: {
    variant: "table",
    minItems: opts?.required ? 1 : 0,
    maxItems: MAX_ATTRIBUTES,
    addLabel: "Thêm đặc tính",
    defaultItem: {
      [AttributeField.Name]: "",
      [AttributeField.Values]: "",
      [AttributeField.Price]: "",
    },
    fields: [
      { key: AttributeField.Name, type: "text", label: "Đặc tính", required: true, placeholder: "Nhập đặc tính", width: "9rem", validation: { maxLength: 50 } },
      { key: AttributeField.Values, type: "text", label: "Giá trị", required: true, placeholder: "Nhập các giá trị", width: "100%" },
      { key: AttributeField.Price, type: "number", label: "Giá bán (VND)", placeholder: "VD: 250000", width: "9.5rem", validation: { min: 1 } },
    ],
  },
});
