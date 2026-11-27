import type { Ref } from "react";
import { CommonTable, type CommonTableHandle, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { RECEIPT_REALTIME_INTERVAL_MS, RECEIPT_STATUS_MAP } from "@/constants/receipt.constants";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { receiptService, toReceiptListParams } from "@/services/receipt.service";
import type { Receipt } from "@/types/receipt.types";

/** Khóa cột cũng là tên cột gửi lên API khi sắp xếp: kiểm tra chính tả theo kiểu `Receipt`. */
const key = keyOf<Receipt>();

const columns: TableColumn<Receipt>[] = [
  { key: key("code"), title: "Số phiếu", primary: true, allowCopy: true },
  { key: key("supplierName"), title: "Nhà cung cấp", maxLength: 40 },
  { key: key("warehouseName"), title: "Kho nhận" },
  { key: key("receiptDate"), title: "Ngày chứng từ", type: "date" },
  { key: key("createdAt"), title: "Ngày nhập", type: "date" },
  { key: key("completedAt"), title: "Nhập kho lúc", type: "datetime" },
  { key: key("createdByName"), title: "Người tạo" },
  { key: key("totalQuantity"), title: "Tổng số lượng", type: "number" },
  { key: key("totalAmount"), title: "Giá trị", type: "money" },
  { key: key("status"), title: "Trạng thái", type: "status", statusMap: RECEIPT_STATUS_MAP },
];

/** Bảng phiếu nhập phân trang phía server; thao tác cuối dòng do nơi dùng truyền vào. */
export function ReceiptTable({ tableRef, params, actions, onRowClick, onLoaded }: {
  tableRef: Ref<CommonTableHandle<Receipt>>;
  params: FilterValues;
  actions: RowAction<Receipt>[];
  onRowClick: (receipt: Receipt) => void;
  onLoaded: (rows: Receipt[]) => void;
}) {
  return (
    <CommonTable<Receipt>
      ref={tableRef}
      rowKey="id"
      columns={columns}
      params={params}
      refreshIntervalMs={RECEIPT_REALTIME_INTERVAL_MS}
      minWidth={1280}
      actions={actions}
      onRowClick={onRowClick}
      onLoaded={onLoaded}
      fetcher={async (req) => {
        const page = await receiptService.list({ ...toReceiptListParams(params), ...pageOf(req), sorting: req.sorting });
        return { totalCount: page.total, items: page.items };
      }}
    />
  );
}
