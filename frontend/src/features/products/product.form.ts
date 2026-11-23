import { createElement } from "react";
import type { FormConfig, FormValues, Option } from "@/components/common";
import { PRODUCT_DESCRIPTION_MAX_LENGTH, PRODUCT_NAME_MAX_LENGTH, ProductField } from "@/constants/product.constants";
import { PRODUCT_CODE_PATTERN } from "@/constants/sku.constants";
import { attributeRows, attributesFormField, attributesOf } from "@/lib/attribute-form";
import { getCompatibleUnitOptions } from "@/lib/group-unit-filter";
import type { CategoryOption } from "@/types/category.types";
import type { Product, ProductInput, UpdateProductInput } from "@/types/product.types";
import { ProductImagePicker } from "./components/ProductImagePicker";

/** Nhóm hàng hóa hiện loại đi kèm để chọn: loại được suy ra từ nhóm nên không có ô chọn loại riêng. */
const groupOptions = (groups: CategoryOption[]): Option[] => groups.map((g) => ({ value: g.id, label: `${g.productTypeName} › ${g.name}` }));
const unitOptions = (units: CategoryOption[]): Option[] => units.map((u) => ({ value: u.id, label: u.name }));

/** Giữ nhóm / đơn vị hiện tại của sản phẩm trong danh sách chọn dù danh mục đó đã ngưng dùng, để form sửa không bị trống. */
function withCurrent(options: Option[], current: { id: string | null; label: string | null }): Option[] {
  if (!current.id || !current.label || options.some((o) => o.value === current.id)) return options;
  return [{ value: current.id, label: current.label }, ...options];
}

/** Lưới 12 cột: mỗi ô chiếm nửa hàng. */
const FORM_COLUMNS = 6;
const FORM_FULL_WIDTH = 12;

interface Categories { groups: CategoryOption[]; units: CategoryOption[] }

/** Lưới 2 cột đều nhau; tên chiếm cả hàng khi không có ô mã đứng cạnh (form sửa). */
const commonFields = (o: {
  groups: Option[];
  categories: Categories;
  nameColumns: number;
  currentProduct?: Product;
  attributesRequired?: boolean;
}): FormConfig["fields"] => [
  { key: ProductField.Name, type: "text", label: "Tên sản phẩm", required: true, placeholder: "VD: Áo thun SASCO", layout: { columns: o.nameColumns }, validation: { maxLength: PRODUCT_NAME_MAX_LENGTH } },
  {
    key: ProductField.ProductGroup,
    type: "select",
    label: "Nhóm hàng hóa",
    required: true,
    placeholder: "Chọn nhóm hàng hóa",
    searchable: true,
    options: o.groups,
    validation: { errorMessage: "Chọn nhóm hàng hóa" },
    onChange: (v, ctx) => {
      const compatible = getCompatibleUnitOptions(String(v), o.categories.groups, o.categories.units);
      const currentUnit = ctx.values[ProductField.UnitId];
      if (currentUnit && !compatible.some((u) => u.value === currentUnit)) {
        ctx.setValue(ProductField.UnitId, "");
      }
    },
  },
  {
    key: ProductField.UnitId,
    type: "select",
    label: "Đơn vị tính",
    required: true,
    placeholder: "Chọn đơn vị tính",
    options: (values) => {
      const list = getCompatibleUnitOptions(String(values[ProductField.ProductGroup] ?? ""), o.categories.groups, o.categories.units);
      return o.currentProduct ? withCurrent(list, { id: o.currentProduct.unitId, label: o.currentProduct.unitName }) : list;
    },
    validation: { errorMessage: "Chọn đơn vị tính" },
  },
  {
    key: ProductField.Image,
    type: "template",
    label: "Ảnh sản phẩm",
    layout: { columns: 12 },
    render: ({ value, set }) =>
      createElement(ProductImagePicker, {
        value: value as string | undefined,
        onChange: (v: string | null) => set(v ?? ""),
      }),
  },
  { key: ProductField.Description, type: "textarea", label: "Mô tả", rows: 2, layout: { columns: 12 }, validation: { maxLength: PRODUCT_DESCRIPTION_MAX_LENGTH } },
  attributesFormField(ProductField.Attributes, { required: o.attributesRequired }),
];

/** Cấu hình form thêm sản phẩm (dùng với FormDialog). */
export function createProductFormConfig(c: Categories): FormConfig {
  return {
    title: "Thêm sản phẩm",
    description: "Mã sản phẩm không đổi được sau khi tạo vì mã SKU được sinh từ mã sản phẩm.",
    submitLabel: "Thêm sản phẩm",
    defaultColumns: FORM_COLUMNS,
    fields: [
      { key: ProductField.Code, type: "text", label: "Mã sản phẩm", required: true, uppercase: true, placeholder: "VD: AO-THUN",
        validation: { pattern: PRODUCT_CODE_PATTERN, errorMessage: "Mã chỉ gồm chữ, số, gạch ngang hoặc gạch dưới (tối đa 30 ký tự)" } },
      ...commonFields({ groups: groupOptions(c.groups), categories: c, nameColumns: FORM_COLUMNS, attributesRequired: true }),
    ],
  };
}

/** Cấu hình form sửa sản phẩm. Đặc tính đổi không làm thay đổi các SKU đã có. */
export function editProductFormConfig(product: Product, c: Categories): FormConfig {
  const groups = withCurrent(groupOptions(c.groups), { id: product.productGroupId, label: product.productGroupName });
  return {
    title: "Chỉnh sửa sản phẩm",
    description: `${product.code} · Đổi đặc tính không làm thay đổi các SKU đã có.`,
    isEdit: true,
    submitLabel: "Lưu thay đổi",
    defaultColumns: FORM_COLUMNS,
    data: {
      [ProductField.Name]: product.name,
      [ProductField.ProductGroup]: product.productGroupId ?? "",
      [ProductField.UnitId]: product.unitId ?? "",
      [ProductField.Description]: product.description,
      [ProductField.Image]: product.image ?? "",
      [ProductField.Attributes]: attributeRows(product.attributes),
    },
    fields: commonFields({ groups, categories: c, nameColumns: FORM_FULL_WIDTH, currentProduct: product, attributesRequired: true }),
  };
}

const text = (v: FormValues, key: ProductField) => String(v[key]);

/** Giá trị form sửa → thân yêu cầu API sửa sản phẩm. */
export function toUpdateProductInput(v: FormValues): UpdateProductInput {
  return {
    name: text(v, ProductField.Name),
    productGroupId: text(v, ProductField.ProductGroup),
    unitId: text(v, ProductField.UnitId),
    description: text(v, ProductField.Description),
    image: (v[ProductField.Image] as string) || null,
    attributes: attributesOf(v[ProductField.Attributes] as FormValues[]),
  };
}

/** Giá trị form thêm → thân yêu cầu API tạo sản phẩm. Hệ thống luôn tự động tạo SKU tương ứng. */
export function toProductInput(v: FormValues): ProductInput {
  return { ...toUpdateProductInput(v), code: text(v, ProductField.Code), generateSkus: true };
}
