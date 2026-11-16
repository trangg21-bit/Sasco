import type { FormConfig, FormValues } from "@/components/common";
import { GenerateSkuField, PRODUCT_CODE_PATTERN, UpdateSkuField } from "@/constants/sku.constants";
import { attributesFormField, attributesOf } from "@/lib/attribute-form";
import { getCompatibleUnitOptions } from "@/lib/group-unit-filter";
import type { CategoryOption } from "@/types/category.types";
import type { GenerateSkuInput, Sku, UpdateSkuInput } from "@/types/sku.types";

/** Cấu hình form tạo sản phẩm và tự động sinh SKU từ đặc tính (dùng với FormDialog). */
export function generateSkuFormConfig(o: { groups: CategoryOption[]; units: CategoryOption[] }): FormConfig {
  return {
    title: "Tạo SKU tự động",
    description: "Mỗi tổ hợp giá trị đặc tính tạo một SKU (mã = mã sản phẩm + giá trị). Không nhập đặc tính thì tạo một SKU duy nhất. Mã sản phẩm đã có thì chỉ bổ sung SKU còn thiếu.",
    submitLabel: "Tạo SKU",
    defaultColumns: 6,
    fields: [
      { key: GenerateSkuField.ProductCode, type: "text", label: "Mã sản phẩm", required: true, placeholder: "VD: AO-THUN",
        validation: { pattern: PRODUCT_CODE_PATTERN, errorMessage: "Mã chỉ gồm chữ, số, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)" } },
      { key: GenerateSkuField.ProductName, type: "text", label: "Tên sản phẩm", required: true, placeholder: "VD: Áo thun SASCO", validation: { maxLength: 150 } },
      { key: GenerateSkuField.ProductGroup, type: "select", label: "Nhóm hàng hóa", required: true, placeholder: "Chọn nhóm hàng hóa", searchable: true,
        options: o.groups.map((g) => ({ value: g.id, label: `${g.productTypeName} › ${g.name}` })),
        validation: { errorMessage: "Chọn nhóm hàng hóa" },
        onChange: (v, ctx) => {
          const compatible = getCompatibleUnitOptions(String(v), o.groups, o.units);
          const currentUnit = ctx.values[GenerateSkuField.UnitId];
          if (currentUnit && !compatible.some((u) => u.value === currentUnit)) {
            ctx.setValue(GenerateSkuField.UnitId, "");
          }
        },
      },
      { key: GenerateSkuField.UnitId, type: "select", label: "Đơn vị tính", required: true, placeholder: "Chọn đơn vị tính",
        options: (values) => getCompatibleUnitOptions(String(values[GenerateSkuField.ProductGroup] ?? ""), o.groups, o.units),
        validation: { errorMessage: "Chọn đơn vị tính" } },
      { key: GenerateSkuField.Description, type: "textarea", label: "Mô tả", rows: 2, layout: { columns: 12 }, validation: { maxLength: 500 } },
      attributesFormField(GenerateSkuField.Attributes),
    ],
  };
}

/** Giá trị form → thân yêu cầu API tạo SKU. */
export function toGenerateSkuInput(v: FormValues): GenerateSkuInput {
  return {
    productCode: String(v[GenerateSkuField.ProductCode]),
    productName: String(v[GenerateSkuField.ProductName]),
    productGroupId: String(v[GenerateSkuField.ProductGroup]),
    unitId: String(v[GenerateSkuField.UnitId]),
    description: String(v[GenerateSkuField.Description]),
    attributes: attributesOf(v[GenerateSkuField.Attributes] as FormValues[]),
  };
}

/** Cấu hình form sửa SKU: tên, mã vạch, trạng thái. Mã SKU và đặc tính không đổi để RFID / tồn kho luôn trỏ đúng. */
export function editSkuFormConfig(sku: Sku): FormConfig {
  return {
    title: "Chỉnh sửa SKU",
    description: `${sku.code} · ${sku.productName}`,
    isEdit: true,
    submitLabel: "Lưu thay đổi",
    defaultColumns: 12,
    data: { [UpdateSkuField.Name]: sku.name, [UpdateSkuField.Barcode]: sku.barcode ?? "", [UpdateSkuField.Active]: sku.active },
    fields: [
      { key: UpdateSkuField.Name, type: "text", label: "Tên SKU", required: true, placeholder: "Nhập tên SKU", validation: { maxLength: 250 } },
      { key: UpdateSkuField.Barcode, type: "text", label: "Mã vạch", placeholder: "Bỏ trống nếu chưa có", validation: { maxLength: 50 } },
      { key: UpdateSkuField.Active, type: "checkbox", label: "Trạng thái", checkboxText: "Đang sử dụng" },
    ],
  };
}

/** Giá trị form → thân yêu cầu API sửa SKU. */
export function toUpdateSkuInput(v: FormValues): UpdateSkuInput {
  const barcode = String(v[UpdateSkuField.Barcode]);
  return { name: String(v[UpdateSkuField.Name]), barcode: barcode === "" ? null : barcode, active: v[UpdateSkuField.Active] === true };
}
