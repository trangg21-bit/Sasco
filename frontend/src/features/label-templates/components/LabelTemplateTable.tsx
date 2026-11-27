import type { Ref } from "react";
import { CommonTable, type CommonTableHandle, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { pageOf } from "@/lib/paged";
import { labelTemplateService } from "@/services/label-template.service";
import type { LabelTemplate } from "@/types/label-template.types";

const columns: TableColumn<LabelTemplate>[] = [
  { key: "code", title: "Mã mẫu", primary: true },
  { key: "name", title: "Tên mẫu", maxLength: 40 },
  { key: "size", title: "Kích thước", sortField: "widthMm", render: (t) => <span className="num">{t.widthMm} × {t.heightMm} mm</span> },
  { key: "isDefault", title: "Mặc định", render: (t) => (t.isDefault ? <StatusBadge status="Mặc định" tone="brand" /> : <span className="text-muted-foreground">—</span>) },
  { key: "active", title: "Trạng thái", render: (t) => <StatusBadge status={t.active ? "Đang dùng" : "Ngưng dùng"} tone={t.active ? "success" : "neutral"} /> },
  { key: "rfidCount", title: "RFID đang dùng", type: "number" },
  { key: "updatedAt", title: "Cập nhật", type: "datetime" },
];

/** Bảng mẫu tem phân trang phía server; thao tác cuối dòng do nơi dùng truyền vào. */
export function LabelTemplateTable({ tableRef, params, actions, onRowClick, onLoaded }: {
  tableRef: Ref<CommonTableHandle<LabelTemplate>>;
  params: FilterValues;
  actions: RowAction<LabelTemplate>[];
  onRowClick: (template: LabelTemplate) => void;
  onLoaded: (rows: LabelTemplate[]) => void;
}) {
  return (
    <CommonTable<LabelTemplate>
      ref={tableRef}
      rowKey="id"
      columns={columns}
      params={params}
      minWidth={900}
      actions={actions}
      onRowClick={onRowClick}
      onLoaded={onLoaded}
      fetcher={async (req) => {
        const page = await labelTemplateService.list({ ...params, ...pageOf(req), sorting: req.sorting });
        return { totalCount: page.total, items: page.items };
      }}
    />
  );
}
