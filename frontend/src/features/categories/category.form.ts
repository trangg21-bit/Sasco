import type { FormConfig, FormField, FormValues } from "@/components/common";
import {
  CATEGORY_TEXT, CODE_MAX_LENGTH, CODE_PATTERN, CategoryField, DESCRIPTION_MAX_LENGTH, MAX_SORT_ORDER, SYMBOL_MAX_LENGTH,
} from "@/constants/category.constants";
import { CategoryKind, type Category, type CategoryInput, type CategoryOption } from "@/types/category.types";

/** Danh mục nào có trường thứ tự hiển thị. */
const hasSortOrder = (kind: CategoryKind) => kind !== CategoryKind.Units;

/** Cấu hình form thêm mới (`category` là null) hoặc sửa, dùng với FormDialog. Mã chỉ nhập khi thêm mới. */
export function categoryFormConfig(kind: CategoryKind, category: Category | null, typeOptions: CategoryOption[], unitOptions: CategoryOption[] = []): FormConfig {
  const text = CATEGORY_TEXT[kind];
  const editing = category !== null;
  const fields: FormField[] = [
    { key: CategoryField.Code, type: "text", label: "Mã", required: true, disabled: editing, placeholder: "VD: HANG-MIEN-THUE",
      ...(editing ? { description: "Mã không đổi sau khi tạo." } : {}),
      validation: { pattern: CODE_PATTERN, maxLength: CODE_MAX_LENGTH, errorMessage: "Mã chỉ gồm chữ, số, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)" } },
    ...(kind === CategoryKind.ProductGroups ? [{
      key: CategoryField.ProductType, type: "select" as const, label: "Loại hàng hóa", required: true, placeholder: "Chọn loại hàng hóa", searchable: true,
      // Giữ lại loại hiện tại trong danh sách chọn kể cả khi loại đó đã ngưng dùng, để form sửa luôn hiện đúng tên.
      options: [
        ...typeOptions.map((o) => ({ value: o.id, label: `${o.code} · ${o.name}` })),
        ...(category?.productTypeId && !typeOptions.some((o) => o.id === category.productTypeId)
          ? [{ value: category.productTypeId, label: `${category.productTypeCode} · ${category.productTypeName}` }] : []),
      ],
      validation: { errorMessage: "Chọn loại hàng hóa" },
    }, {
      key: CategoryField.UnitIds, type: "multiselect" as const, label: "Đơn vị tính áp dụng",
      placeholder: "Chọn các đơn vị tính áp dụng cho nhóm này (để trống nếu áp dụng tất cả)",
      searchable: true,
      options: unitOptions.map((o) => ({ value: o.id, label: `${o.code} · ${o.name}` })),
      layout: { columns: 12 },
      description: "Chỉ các đơn vị tính được chọn mới hiển thị trong dropdown Đơn vị tính khi tạo SKU / sản phẩm thuộc nhóm này.",
    }] : []),
    { key: CategoryField.Name, type: "text", label: "Tên", required: true, placeholder: `Nhập tên ${text.singular}`,
      validation: { maxLength: text.nameMaxLength, errorMessage: "Nhập tên" } },
    ...(kind === CategoryKind.Units ? [{ key: CategoryField.Symbol, type: "text" as const, label: "Ký hiệu", placeholder: "VD: kg", validation: { maxLength: SYMBOL_MAX_LENGTH } }] : []),
    ...(hasSortOrder(kind) ? [{ key: CategoryField.SortOrder, type: "number" as const, label: "Thứ tự hiển thị", placeholder: "VD: 1", defaultValue: 0, validation: { min: 0, max: MAX_SORT_ORDER } }] : []),
    { key: CategoryField.Description, type: "textarea", label: "Mô tả", rows: 2, layout: { columns: 12 }, validation: { maxLength: DESCRIPTION_MAX_LENGTH } },
    { key: CategoryField.Active, type: "checkbox", label: "Trạng thái", checkboxText: "Đang sử dụng", defaultValue: true, layout: { columns: 12 } },
  ];
  return {
    title: `Thêm ${text.singular}`,
    editTitle: `Chỉnh sửa ${text.singular}`,
    description: text.description,
    isEdit: editing,
    defaultColumns: 6,
    submitLabel: editing ? "Lưu thay đổi" : `Thêm ${text.singular}`,
    ...(category ? {
      data: {
        [CategoryField.Code]: category.code,
        [CategoryField.ProductType]: category.productTypeId ?? "",
        [CategoryField.UnitIds]: category.unitIds ?? [],
        [CategoryField.Name]: category.name,
        [CategoryField.Symbol]: category.symbol ?? "",
        [CategoryField.SortOrder]: category.sortOrder ?? 0,
        [CategoryField.Description]: category.description,
        [CategoryField.Active]: category.active,
      },
    } : {}),
    fields,
  };
}

/** Giá trị form → thân yêu cầu API. Mã chỉ gửi khi thêm mới; chỉ gửi các trường mà danh mục đó có. */
export function toCategoryInput(kind: CategoryKind, v: FormValues, editing: boolean): CategoryInput {
  const symbol = String(v[CategoryField.Symbol]);
  return {
    ...(editing ? {} : { code: String(v[CategoryField.Code]) }),
    name: String(v[CategoryField.Name]),
    description: String(v[CategoryField.Description]),
    active: v[CategoryField.Active] === true,
    ...(hasSortOrder(kind) ? { sortOrder: Number(v[CategoryField.SortOrder]) } : {}),
    ...(kind === CategoryKind.ProductGroups ? {
      productTypeId: String(v[CategoryField.ProductType]),
      unitIds: (v[CategoryField.UnitIds] as string[] | undefined) ?? [],
    } : {}),
    ...(kind === CategoryKind.Units ? { symbol: symbol === "" ? null : symbol } : {}),
  };
}
