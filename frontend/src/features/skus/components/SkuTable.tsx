import type { Ref } from "react";
import { CommonTable, type CommonTableHandle, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { activeLabel } from "@/constants/status.constants";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { skuService } from "@/services/sku.service";
import type { Sku } from "@/types/sku.types";

const key = keyOf<Sku>();

/** "Size: S, Màu: Đỏ" */
const describeAttributes = (attributes: Sku["attributes"]) => Object.entries(attributes).map(([name, value]) => `${name}: ${value}`).join(", ");

const columns: TableColumn<Sku>[] = [
  { key: key("code"), title: "Mã SKU", primary: true, allowCopy: true },
  { key: key("name"), title: "Tên SKU", maxLength: 40 },
  { key: key("productName"), title: "Sản phẩm", maxLength: 30 },
  { key: key("productGroupName"), title: "Nhóm hàng hóa", sortable: false, render: (s) => s.productGroupName },
  { key: key("attributes"), title: "Đặc tính", sortable: false, render: (s) => describeAttributes(s.attributes) },
  { key: key("unit"), title: "ĐVT", sortable: false },
  { key: key("barcode"), title: "Mã vạch", render: (s) => s.barcode },
  {
    key: key("costPrice"),
    title: "Giá nhập (VND)",
    render: (s) =>
      s.costPrice != null ? (
        <span className="font-semibold text-slate-700">
          {new Intl.NumberFormat("vi-VN").format(s.costPrice)} ₫
        </span>
      ) : (
        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-500">
          Chưa có giá
        </span>
      ),
  },
  {
    key: key("price"),
    title: "Giá bán (VND)",
    render: (s) =>
      s.price != null ? (
        <span className="font-semibold text-emerald-700">
          {new Intl.NumberFormat("vi-VN").format(s.price)} ₫
        </span>
      ) : (
        <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
          Chưa có giá
        </span>
      ),
  },
  { key: key("active"), title: "Trạng thái",
    render: (s) => <StatusBadge status={activeLabel(s.active)} tone={s.active ? "success" : "neutral"} /> },
];

/** Bảng SKU phân trang phía server; thao tác cuối dòng do nơi dùng truyền vào. */
export function SkuTable({ tableRef, params, actions }: { tableRef: Ref<CommonTableHandle<Sku>>; params: FilterValues; actions: RowAction<Sku>[] }) {
  return (
    <CommonTable<Sku>
      ref={tableRef}
      rowKey="id"
      columns={columns}
      params={params}
      minWidth={1160}
      actions={actions}
      fetcher={async (req) => {
        const page = await skuService.list({ ...params, ...pageOf(req), sorting: req.sorting });
        return { totalCount: page.total, items: page.items };
      }}
    />
  );
}
