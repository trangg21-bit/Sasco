import { Package } from "lucide-react";
import { ViewDialog, type ViewAction, type ViewField, type ViewTab } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_MAP, PRODUCT_STATUS_TONE, ProductField } from "@/constants/product.constants";
import { ATTRIBUTE_VALUE_SEPARATOR } from "@/constants/sku.constants";
import { useProductDetail } from "@/hooks/product.hooks";
import type { Product } from "@/types/product.types";
import { ProductSkuManager } from "./ProductSkuManager";

const formatVND = (v: number | null | undefined) =>
  v != null ? `${new Intl.NumberFormat("vi-VN").format(v)} ₫` : "Chưa có giá";

const attributeColumns: ViewField[] = [
  { key: "name", label: "Đặc tính" },
  { key: "valuesText", label: "Giá trị" },
  { key: "priceText", label: "Giá bán" },
];

const infoFields: ViewField[] = [
  {
    key: ProductField.Image,
    label: "Ảnh sản phẩm",
    layout: { columns: 12 },
    render: ({ data }) => {
      const img = data[ProductField.Image] as string | undefined;
      if (!img) {
        return (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-border/80 bg-muted/20 px-3.5 py-3">
            <div className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground/60 shrink-0">
              <Package className="size-5" />
            </div>
            <p className="text-xs text-muted-foreground">
              Chưa có ảnh sản phẩm (bấm nút <span className="font-medium text-foreground">&quot;Chỉnh sửa&quot;</span> bên dưới để tải ảnh lên)
            </p>
          </div>
        );
      }
      return (
        <div className="flex items-center gap-4">
          <a href={img} target="_blank" rel="noreferrer" title="Bấm để xem ảnh phóng to">
            <img
              src={img}
              alt="Ảnh sản phẩm"
              className="size-20 rounded-xl border border-border object-cover shadow-2xs hover:opacity-90 transition-opacity bg-muted cursor-pointer"
            />
          </a>
          <div className="text-xs text-muted-foreground space-y-0.5">
            <p className="font-medium text-foreground">Ảnh đại diện sản phẩm</p>
            <p className="text-[11px]">Bấm vào ảnh để mở xem toàn màn hình</p>
          </div>
        </div>
      );
    },
  },
  { key: "status", label: "Trạng thái", type: "status", statusMap: PRODUCT_STATUS_MAP },
  { key: "productTypeName", label: "Loại hàng hóa" },
  { key: "productGroupName", label: "Nhóm hàng hóa" },
  { key: "unitName", label: "Đơn vị tính" },
  { key: "createdAt", label: "Tạo lúc", type: "datetime" },
  { key: "updatedAt", label: "Cập nhật lúc", type: "datetime" },
  { key: "description", label: "Mô tả", layout: { columns: 12 } },
  { key: "attributes", label: "Đặc tính", type: "array", columns: attributeColumns, hidden: (d) => (d["attributes"] as unknown[]).length === 0 },
];

/** Xem chi tiết một sản phẩm: thông tin + quản lý toàn diện SKU (tải theo sản phẩm), kèm nút hành động. */
export function ProductDetail({ product, onClose, actions }: {
  product: Product | null;
  onClose: () => void;
  actions: ViewAction[];
}) {
  const detail = useProductDetail(product?.id ?? null);
  if (!product) return null;

  const current = detail.data ?? product;
  const data = {
    ...current,
    attributes: current.attributes.map((a) => ({
      name: a.name,
      valuesText: a.values.join(`${ATTRIBUTE_VALUE_SEPARATOR} `),
      priceText: formatVND(a.price),
    })),
  };
  const tabs: ViewTab[] = [
    { key: "info", label: "Thông tin", fields: infoFields },
    {
      key: "skus",
      label: `SKU (${current.skuCount.toLocaleString("vi-VN")})`,
      render: () => <ProductSkuManager product={current} onRefresh={() => void detail.refetch()} />,
    },
  ];

  return (
    <ViewDialog
      open
      onOpenChange={(o) => !o && onClose()}
      className="sm:max-w-5xl lg:max-w-6xl"
      config={{
        title: current.name,
        subtitle: current.code,
        badge: <StatusBadge status={PRODUCT_STATUS_LABEL[current.status]} tone={PRODUCT_STATUS_TONE[current.status]} />,
        data,
        tabs,
        actions,
      }}
    />
  );
}
