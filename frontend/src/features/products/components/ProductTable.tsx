import type { Ref } from "react";
import { CommonTable, type CommonTableHandle, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { ProductThumbnail } from "@/components/app/Avatar";
import { PRODUCT_STATUS_MAP } from "@/constants/product.constants";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { productService, toProductFilterParams } from "@/services/product.service";
import type { Product } from "@/types/product.types";

/** Khóa cột cũng là tên cột gửi lên API khi sắp xếp: kiểm tra chính tả theo kiểu `Product`. */
const key = keyOf<Product>();

const columns: TableColumn<Product>[] = [
  { key: key("code"), title: "Mã sản phẩm", primary: true, allowCopy: true },
  {
    key: key("image"),
    title: "Ảnh sản phẩm",
    sortable: false,
    align: "center",
    render: (p) => (
      <div className="flex items-center justify-center">
        <ProductThumbnail name={p.name} sku={p.code} image={p.image} />
      </div>
    ),
  },
  { key: key("name"), title: "Tên sản phẩm", maxLength: 40 },
  { key: key("productTypeName"), title: "Loại hàng hóa", render: (p) => p.productTypeName },
  { key: key("productGroupName"), title: "Nhóm hàng hóa", render: (p) => p.productGroupName },
  { key: key("unitName"), title: "ĐVT" },
  { key: key("skuCount"), title: "Số SKU", type: "number" },
  { key: key("status"), title: "Trạng thái", type: "status", statusMap: PRODUCT_STATUS_MAP },
  { key: key("updatedAt"), title: "Cập nhật", type: "datetime" },
];

/** Bảng sản phẩm phân trang phía server. Thao tác cuối dòng và mở chi tiết do nơi dùng truyền vào. */
export function ProductTable({ tableRef, params, actions, onRowClick, onLoaded }: {
  tableRef: Ref<CommonTableHandle<Product>>;
  params: FilterValues;
  actions: RowAction<Product>[];
  onRowClick: (product: Product) => void;
  onLoaded: (rows: Product[]) => void;
}) {
  return (
    <CommonTable<Product>
      ref={tableRef}
      rowKey="id"
      columns={columns}
      params={params}
      minWidth={1180}
      defaultSort={{ field: "createdAt", order: -1 }}
      actions={actions}
      onRowClick={onRowClick}
      onLoaded={onLoaded}
      fetcher={async (req) => {
        const page = await productService.list({ ...toProductFilterParams(params), ...pageOf(req), sorting: req.sorting });
        return { totalCount: page.total, items: page.items };
      }}
    />
  );
}
