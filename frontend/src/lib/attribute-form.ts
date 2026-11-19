import type { FormField, FormValues } from "@/components/common";
import { ATTRIBUTE_VALUE_SEPARATOR, AttributeField, MAX_ATTRIBUTES, MAX_ATTRIBUTE_VALUES, MAX_SKU_VARIANTS } from "@/constants/sku.constants";
import type { ProductAttribute } from "@/types/sku.types";

/** "S, M, L" → ["S", "M", "L"] (bỏ khoảng trắng và giá trị rỗng). */
const splitValues = (text: unknown): string[] =>
  String(text).split(ATTRIBUTE_VALUE_SEPARATOR).map((v) => v.trim()).filter((v) => v !== "");

/** Các dòng của bảng đặc tính trong form → danh sách đặc tính gửi API. */
export const attributesOf = (rows: FormValues[]): ProductAttribute[] =>
  rows.map((r) => {
    const rawCost = r[AttributeField.CostPrice];
    const rawPrice = r[AttributeField.Price];
    const costPrice = rawCost !== "" && rawCost != null && !Number.isNaN(Number(rawCost)) ? Number(rawCost) : null;
    const price = rawPrice !== "" && rawPrice != null && !Number.isNaN(Number(rawPrice)) ? Number(rawPrice) : null;
    return {
      name: String(r[AttributeField.Name]),
      values: splitValues(r[AttributeField.Values]),
      ...(costPrice != null ? { costPrice } : {}),
      ...(price != null ? { price } : {}),
    };
  });

/** Danh sách đặc tính từ API → các dòng của bảng đặc tính trong form. */
export const attributeRows = (attributes: ProductAttribute[]): FormValues[] =>
  attributes.map((a) => ({
    [AttributeField.Name]: a.name,
    [AttributeField.Values]: a.values.join(`${ATTRIBUTE_VALUE_SEPARATOR} `),
    [AttributeField.CostPrice]: a.costPrice != null ? a.costPrice : "",
    [AttributeField.Price]: a.price != null ? a.price : "",
  }));

/** Kiểm tra đặc tính ở client để báo lỗi sớm (backend kiểm tra lại các quy tắc này). */
function checkAttributes(value: unknown): string | null {
  const attributes = attributesOf(value as FormValues[]);
  const names = attributes.map((a) => a.name.toLowerCase());
  if (new Set(names).size !== names.length) return "Tên đặc tính không được trùng nhau";
  for (const a of attributes) {
    if (a.values.length === 0) return `Đặc tính "${a.name}" cần ít nhất một giá trị`;
    if (a.values.length > MAX_ATTRIBUTE_VALUES) return `Đặc tính "${a.name}" tối đa ${MAX_ATTRIBUTE_VALUES} giá trị`;
    if (new Set(a.values.map((v) => v.toLowerCase())).size !== a.values.length) return `Đặc tính "${a.name}" có giá trị trùng nhau`;
    if (a.costPrice !== null && a.costPrice !== undefined && (a.costPrice < 0 || !Number.isInteger(a.costPrice))) {
      return `Đặc tính "${a.name}": Giá nhập phải là số nguyên không âm (≥ 0)`;
    }
    if (a.price !== null && a.price !== undefined && (a.price <= 0 || !Number.isInteger(a.price))) {
      return `Đặc tính "${a.name}": Giá bán phải là số nguyên dương (> 0)`;
    }
  }
  const total = attributes.reduce((n, a) => n * a.values.length, 1);
  return total > MAX_SKU_VARIANTS ? `Tổ hợp tạo ra ${total} SKU, tối đa ${MAX_SKU_VARIANTS} SKU mỗi lần` : null;
}

/** Field "Đặc tính sản phẩm" dùng chung cho form tạo SKU và form sản phẩm. */
export const attributesFormField = (key: string): FormField => ({
  key, type: "array", label: "Đặc tính sản phẩm", validation: { custom: checkAttributes },
  arrayConfig: {
    variant: "table", maxItems: MAX_ATTRIBUTES, addLabel: "Thêm đặc tính",
    defaultItem: {
      [AttributeField.Name]: "",
      [AttributeField.Values]: "",
      [AttributeField.CostPrice]: "",
      [AttributeField.Price]: "",
    },
    fields: [
      { key: AttributeField.Name, type: "text", label: "Đặc tính", required: true, placeholder: "Nhập đặc tính", width: "9rem", validation: { maxLength: 50 } },
      { key: AttributeField.Values, type: "text", label: `Các giá trị (cách nhau bằng "${ATTRIBUTE_VALUE_SEPARATOR}")`, required: true, placeholder: "Nhập các giá trị", width: "100%" },
      { key: AttributeField.CostPrice, type: "number", label: "Giá nhập (VND)", placeholder: "VD: 150000", width: "9.5rem", validation: { min: 0 } },
      { key: AttributeField.Price, type: "number", label: "Giá bán (VND)", placeholder: "VD: 250000", width: "9.5rem", validation: { min: 1 } },
    ],
  },
});
