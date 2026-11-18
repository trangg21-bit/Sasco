import type { FormConfig, FormValues } from "@/components/common";
import { DEFAULT_LABEL_ELEMENTS, LABEL_ELEMENT_OPTIONS } from "@/constants/label-template.constants";
import { LabelElementType, type LabelElement, type LabelTemplate, type LabelTemplateInput } from "@/types/label-template.types";

const num = (v: unknown) => (typeof v === "number" ? v : Number(v));

/** Kiểm tra bố cục ở client để báo lỗi sớm (backend kiểm tra lại các quy tắc này). */
function checkElements(value: unknown, all: FormValues): string | null {
  const rows = (Array.isArray(value) ? value : []) as FormValues[];
  const types = rows.map((r) => r["type"]);
  if (new Set(types).size !== types.length) return "Mỗi loại thành phần chỉ xuất hiện một lần";
  if (!rows.some((r) => r["type"] === LabelElementType.Epc && r["visible"] === true)) return "Tem phải hiển thị mã RFID (EPC)";
  const w = num(all["widthMm"]), h = num(all["heightMm"]);
  if (rows.some((r) => num(r["x"]) > w || num(r["y"]) > h)) return "Có thành phần nằm ngoài khung tem";
  return null;
}

/** Cấu hình form thêm mới / chỉnh sửa mẫu tem (dùng với FormDialog). */
export function labelTemplateFormConfig(template?: LabelTemplate | null): FormConfig {
  return {
    title: "Thêm mẫu tem",
    editTitle: "Chỉnh sửa mẫu tem",
    description: "Cấu hình kích thước và các thông tin hiển thị trên tem RFID.",
    isEdit: !!template,
    submitLabel: template ? "Lưu thay đổi" : "Thêm mẫu tem",
    ...(template ? { data: { ...template, elements: template.layout.elements } } : {}),
    fields: [
      { key: "code", type: "text", label: "Mã mẫu", required: true, uppercase: true, placeholder: "VD: TEM-50X30", layout: { columns: 6 },
        validation: { pattern: "^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$", errorMessage: "Mã chỉ gồm chữ, số, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)" } },
      { key: "name", type: "text", label: "Tên mẫu", required: true, placeholder: "VD: Tem 50 × 30 mm", layout: { columns: 6 }, validation: { maxLength: 150 } },
      { key: "widthMm", type: "number", label: "Rộng (mm)", required: true, placeholder: "VD: 50", defaultValue: 50, layout: { columns: 6 }, validation: { min: 10, max: 300 } },
      { key: "heightMm", type: "number", label: "Cao (mm)", required: true, placeholder: "VD: 30", defaultValue: 30, layout: { columns: 6 }, validation: { min: 10, max: 300 } },
      { key: "description", type: "textarea", label: "Mô tả", rows: 2, layout: { columns: 12 }, validation: { maxLength: 500 } },
      { key: "isDefault", type: "checkbox", label: "Mẫu mặc định", checkboxText: "Đặt làm mẫu mặc định cho RFID mới", layout: { columns: 6 } },
      { key: "active", type: "checkbox", label: "Đang dùng", checkboxText: "Đang sử dụng", defaultValue: true, layout: { columns: 6 },
        validation: { custom: (v, all) => (all["isDefault"] === true && v !== true ? "Mẫu mặc định phải đang sử dụng" : null) } },
      { key: "elements", type: "array", label: "Thành phần trên tem", required: true, defaultValue: DEFAULT_LABEL_ELEMENTS,
        validation: { custom: checkElements },
        arrayConfig: {
          variant: "table", minItems: 1, addLabel: "Thêm thành phần", defaultItem: { type: LabelElementType.Sku, x: 2, y: 2, fontSize: 8, visible: true },
          fields: [
            { key: "type", type: "select", label: "Thành phần", required: true, options: LABEL_ELEMENT_OPTIONS, placeholder: "Chọn" },
            { key: "x", type: "number", label: "X (mm)", required: true, width: "5.5rem", align: "right", validation: { min: 0 } },
            { key: "y", type: "number", label: "Y (mm)", required: true, width: "5.5rem", align: "right", validation: { min: 0 } },
            { key: "fontSize", type: "number", label: "Cỡ chữ", width: "5.5rem", align: "right", validation: { min: 4, max: 72 } },
            { key: "visible", type: "checkbox", label: "Hiển thị", checkboxText: "", width: "5rem" },
          ],
        } },
    ],
  };
}

/** Giá trị form → thân yêu cầu API. */
export function toLabelTemplateInput(v: FormValues): LabelTemplateInput {
  const elements = ((v["elements"] as FormValues[] | undefined) ?? []).map((e): LabelElement => ({
    type: e["type"] as LabelElementType,
    x: num(e["x"]),
    y: num(e["y"]),
    ...(e["fontSize"] == null || e["fontSize"] === "" ? {} : { fontSize: num(e["fontSize"]) }),
    visible: e["visible"] === true,
  }));
  return {
    code: String(v["code"] ?? "").trim().toUpperCase(),
    name: String(v["name"]),
    description: String(v["description"] ?? ""),
    widthMm: num(v["widthMm"]),
    heightMm: num(v["heightMm"]),
    layout: { elements },
    isDefault: v["isDefault"] === true,
    active: v["active"] === true,
  };
}
