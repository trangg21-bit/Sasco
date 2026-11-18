import { ViewDialog, type ViewAction, type ViewField, type ViewTab } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_MAP, PRODUCT_STATUS_TONE } from "@/constants/product.constants";
import { ACTIVE_LABEL, ActiveFilter } from "@/constants/status.constants";
import { ATTRIBUTE_VALUE_SEPARATOR } from "@/constants/sku.constants";
import { useProductDetail } from "@/hooks/product.hooks";
import type { Product } from "@/types/product.types";

const SKU_ACTIVE_LABELS: [string, string] = [ACTIVE_LABEL[ActiveFilter.Active], ACTIVE_LABEL[ActiveFilter.Inactive]];

const formatVND = (v: number | null | undefined) =>
  v != null ? `${new Intl.NumberFormat("vi-VN").format(v)} ₫` : "Chưa có giá";

const attributeColumns: ViewField[] = [
  { key: "name", label: "Đặc tính" },
  { key: "valuesText", label: "Các giá trị" },
  { key: "costPriceText", label: "Giá nhập" },
  { key: "priceText", label: "Giá bán" },
];

const skuColumns: ViewField[] = [
  { key: "code", label: "Mã SKU" },
  { key: "name", label: "Tên SKU" },
  { key: "attributesText", label: "Đặc tính" },
  { key: "barcode", label: "Mã vạch" },
  { key: "costPriceText", label: "Giá nhập" },
  { key: "priceText", label: "Giá bán" },
  { key: "active", label: "Trạng thái", type: "toggle", toggleLabels: SKU_ACTIVE_LABELS },
];

const infoFields: ViewField[] = [
  { key: "status", label: "Trạng thái", type: "status", statusMap: PRODUCT_STATUS_MAP },
  { key: "productTypeName", label: "Loại hàng hóa" },
  { key: "productGroupName", label: "Nhóm hàng hóa" },
  { key: "unitName", label: "Đơn vị tính" },
  { key: "createdAt", label: "Tạo lúc", type: "datetime" },
  { key: "updatedAt", label: "Cập nhật lúc", type: "datetime" },
  { key: "description", label: "Mô tả", layout: { columns: 12 } },
  { key: "attributes", label: "Đặc tính", type: "array", columns: attributeColumns, hidden: (d) => (d["attributes"] as unknown[]).length === 0 },
];

const describe = (attributes: Record<string, string>) => Object.entries(attributes).map(([name, value]) => `${name}: ${value}`).join(", ");

/** Xem chi tiết một sản phẩm: thông tin + danh sách SKU (tải theo sản phẩm), kèm nút hành động và chuyển qua lại giữa các dòng. */
export function ProductDetail({ product, onClose, actions }: {
  product: Product | null;
  onClose: () => void;
  actions: ViewAction[];
}) {
  const detail = useProductDetail(product?.id ?? null);
  if (!product) return null;

  const current = detail.data ?? product;
  const skus = (current.skus ?? []).map((s) => ({
    ...s,
    attributesText: describe(s.attributes),
    costPriceText: formatVND(s.costPrice),
    priceText: formatVND(s.price),
  }));
  const data = {
    ...current,
    attributes: current.attributes.map((a) => ({
      name: a.name,
      valuesText: a.values.join(`${ATTRIBUTE_VALUE_SEPARATOR} `),
      costPriceText: formatVND(a.costPrice),
      priceText: formatVND(a.price),
    })),
    skus,
  };
  const tabs: ViewTab[] = [
    { key: "info", label: "Thông tin", fields: infoFields },
    { key: "skus", label: `SKU (${current.skuCount.toLocaleString("vi-VN")})`,
      fields: [{ key: "skus", type: "array", columns: skuColumns, hidden: () => detail.isPending }] },
  ];

  return (
    <ViewDialog open onOpenChange={(o) => !o && onClose()}
      config={{
        title: current.name,
        subtitle: current.code,
        badge: <StatusBadge status={PRODUCT_STATUS_LABEL[current.status]} tone={PRODUCT_STATUS_TONE[current.status]} />,
        data,
        tabs,
        actions,
      }} />
  );
}
