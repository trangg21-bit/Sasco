import { useState } from "react";
import placeholderImage from "@/assets/product-placeholder.png";
import { ViewDialog, type ViewAction, type ViewField, type ViewTab } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_MAP, PRODUCT_STATUS_TONE, ProductField } from "@/constants/product.constants";
import { ATTRIBUTE_VALUE_SEPARATOR } from "@/constants/sku.constants";
import { useProductDetail } from "@/hooks/product.hooks";
import type { Product, ProductSku } from "@/types/product.types";
import type { ProductAttribute } from "@/types/sku.types";
import { ProductSkuManager } from "./ProductSkuManager";

const formatVND = (v: number | null | undefined) =>
  v != null ? `${new Intl.NumberFormat("vi-VN").format(v)} ₫` : "Chưa có giá";

function formatAttributePrice(attribute: ProductAttribute, skus: ProductSku[] = []) {
  if (attribute.price != null) return formatVND(attribute.price);

  const name = attribute.name.trim().toLowerCase();
  const values = new Set(attribute.values.map((value) => value.trim()));
  const prices = skus.flatMap((sku) => {
    const matches = Object.entries(sku.attributes).some(
      ([key, value]) => key.trim().toLowerCase() === name && values.has(value),
    );
    return matches && sku.price != null ? [Number(sku.price)] : [];
  });
  if (prices.length === 0) return formatVND(null);

  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  return lowest === highest ? formatVND(lowest) : `${formatVND(lowest)} – ${formatVND(highest)}`;
}

const attributeColumns: ViewField[] = [
  { key: "name", label: "Đặc tính" },
  { key: "valuesText", label: "Giá trị" },
  { key: "priceText", label: "Giá bán" },
];

function ProductDetailImagePreview({ src }: { src?: string | null | undefined }) {
  const trimmed = src?.trim();
  const validSrc = trimmed && trimmed !== "null" && trimmed !== "undefined" ? trimmed : null;
  const [failed, setFailed] = useState(false);

  if (!validSrc) {
    return (
      <div className="flex items-center gap-3.5 rounded-xl border border-dashed border-border/80 bg-muted/20 px-3.5 py-3">
        <img
          src={placeholderImage}
          alt="Chưa có ảnh"
          className="h-10 w-auto object-contain shrink-0"
        />
        <p className="text-xs text-muted-foreground">
          Chưa có ảnh sản phẩm (bấm nút <span className="font-medium text-foreground">&quot;Chỉnh sửa&quot;</span> bên dưới để tải ảnh lên)
        </p>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="flex items-center gap-3.5 rounded-xl border border-dashed border-destructive/40 bg-destructive-soft/10 px-3.5 py-3">
        <img
          src={placeholderImage}
          alt="Lỗi tải ảnh"
          className="h-10 w-auto object-contain shrink-0"
        />
        <div className="text-xs text-muted-foreground space-y-0.5">
          <p className="font-medium text-destructive">Không thể tải ảnh sản phẩm</p>
          <p className="text-[11px]">Đường dẫn ảnh bị lỗi hoặc không khả dụng trên máy chủ.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <a href={validSrc} target="_blank" rel="noreferrer" title="Bấm để xem ảnh phóng to">
        <img
          src={validSrc}
          alt="Ảnh sản phẩm"
          onError={() => setFailed(true)}
          className="size-20 rounded-xl border border-border object-cover shadow-2xs hover:opacity-90 transition-opacity bg-muted cursor-pointer"
        />
      </a>
      <div className="text-xs text-muted-foreground space-y-0.5">
        <p className="font-medium text-foreground">Ảnh đại diện sản phẩm</p>
        <p className="text-[11px]">Bấm vào ảnh để mở xem toàn màn hình</p>
      </div>
    </div>
  );
}

const infoFields: ViewField[] = [
  {
    key: ProductField.Image,
    label: "Ảnh sản phẩm",
    layout: { columns: 12 },
    render: ({ data }) => <ProductDetailImagePreview src={data[ProductField.Image] as string | undefined} />,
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
      priceText: formatAttributePrice(a, current.skus),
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
