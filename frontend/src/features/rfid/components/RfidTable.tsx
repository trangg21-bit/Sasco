import type { Ref } from "react";
import { CommonTable, type CommonTableHandle, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { pageOf } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { RFID_STATUS_MAP } from "@/constants/rfid.constants";
import { rfidService } from "@/services/rfid.service";
import type { RfidTag } from "@/types/rfid.types";

/** Khóa cột cũng là tên cột gửi lên API khi sắp xếp: kiểm tra chính tả theo kiểu `RfidTag`. */
const key = keyOf<RfidTag>();

const columns: TableColumn<RfidTag>[] = [
  { key: key("epc"), title: "Mã RFID", allowCopy: true, primary: true },
  { key: key("skuCode"), title: "SKU" },
  { key: key("skuName"), title: "Tên hàng", maxLength: 30 },
  { key: key("status"), title: "Trạng thái", type: "status", statusMap: RFID_STATUS_MAP },
  { key: key("warehouseName"), title: "Kho hiện tại", render: (t) => t.warehouseName ?? "—" },
  { key: key("areaName"), title: "Khu vực / Quầy", render: (t) => t.areaName ?? <span className="text-muted-foreground">—</span> },
  { key: key("labelTemplateName"), title: "Mẫu tem", render: (t) => t.labelTemplateName ?? <span className="text-muted-foreground">—</span> },
  { key: key("stockedAt"), title: "Vào kho", type: "datetime" },
  { key: key("createdAt"), title: "Ngày tạo", type: "datetime" },
];

/** Bảng RFID phân trang phía server; có thể chọn nhiều dòng. Thao tác cuối dòng do nơi dùng truyền vào. */
export function RfidTable({ tableRef, params, selectable, actions, onRowClick, onLoaded, onSelectionChange }: {
  tableRef: Ref<CommonTableHandle<RfidTag>>;
  params: FilterValues;
  selectable: boolean;
  actions: RowAction<RfidTag>[];
  onRowClick: (tag: RfidTag) => void;
  onLoaded: (rows: RfidTag[]) => void;
  onSelectionChange: (rows: RfidTag[]) => void;
}) {
  return (
    <CommonTable<RfidTag>
      ref={tableRef}
      rowKey="id"
      columns={columns}
      params={params}
      minWidth={980}
      selection={selectable ? "multiple" : "none"}
      onSelectionChange={onSelectionChange}
      actions={actions}
      onRowClick={onRowClick}
      onLoaded={onLoaded}
      fetcher={async (req) => {
        const page = await rfidService.list({ ...params, ...pageOf(req), sorting: req.sorting });
        return { totalCount: page.total, items: page.items };
      }}
    />
  );
}
