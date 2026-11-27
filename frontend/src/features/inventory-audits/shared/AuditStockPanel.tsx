import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import {
  CommonTable,
  FilterBar,
  ViewSidebar,
  type FilterValues,
  type TableColumn,
} from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { AuditSnapshot, AuditTab } from "@/constants/inventory-audit.constants";
import type { AuditDetail, AuditLine } from "@/types/inventory-audit.types";
import { downloadAuditTableExcel } from "./audit-export";

const baseColumns: TableColumn<AuditLine>[] = [
  { key: "skuCode", title: "Mã SKU", primary: true, allowCopy: true },
  { key: "productName", title: "Tên hàng" },
  { key: "groupName", title: "Nhóm hàng" },
  { key: "unitName", title: "Đơn vị" },
];
export function AuditStockPanel({ detail, tab }: { detail?: AuditDetail; tab: string }) {
  const [filters, setFilters] = useState<FilterValues>({});
  const [selected, setSelected] = useState<AuditLine | null>(null);
  const q = String(filters["q"] ?? "").toLocaleLowerCase();
  const kind = tab === AuditTab.Opening ? AuditSnapshot.Opening : AuditSnapshot.Expected;
  const quantity = tab === AuditTab.Opening ? "openingQuantity" : "expectedQuantity";
  const tags = (detail?.tags ?? []).filter((t) => t.snapshotKind === kind);
  const rows = (detail?.lines ?? []).filter(
    (l) =>
      (tab !== AuditTab.Opening || l.openingQuantity > 0) &&
      (!filters["groupName"] || l.groupName === filters["groupName"]) &&
      [l.skuCode, l.productName, ...tags.filter((t) => t.skuId === l.skuId).map((t) => t.epc)].some(
        (v) => v.toLocaleLowerCase().includes(q),
      ),
  );
  const columns: TableColumn<AuditLine>[] = [
    ...baseColumns,
    ...(tab === AuditTab.Expected
      ? [
          { key: "openingQuantity", title: "Đầu ca", type: "number" as const },
          { key: "receiptQuantity", title: "Nhập", type: "number" as const },
          { key: "returnQuantity", title: "Trả lại", type: "number" as const },
          { key: "soldQuantity", title: "Đã bán", type: "number" as const },
          { key: "issueQuantity", title: "Xuất", type: "number" as const },
          { key: "adjustmentQuantity", title: "Điều chỉnh", type: "number" as const },
        ]
      : []),
    {
      key: quantity,
      title: tab === AuditTab.Opening ? "Tồn đầu ca" : "Tồn dự kiến",
      type: "number",
      bold: true,
    },
  ];
  const selectedTags = selected ? tags.filter((t) => t.skuId === selected.skuId) : [];
  return (
    <>
      <Panel>
        <FilterBar
          filters={[
            { key: "q", type: "text", placeholder: "Tìm SKU, tên hàng hoặc EPC" },
            {
              key: "groupName",
              type: "select",
              placeholder: "Nhóm hàng",
              options: [
                ...new Set((detail?.lines ?? []).map((l) => l.groupName).filter(Boolean)),
              ].map((value) => ({ value, label: value })),
            },
          ]}
          onSearch={setFilters}
          controls={[
            { type: "reset" },
            { type: "search" },
            {
              type: "export",
              icon: <FileSpreadsheet />,
              label: "Xuất Excel",
              disabled: () => !detail,
              onClick: () =>
                detail &&
                downloadAuditTableExcel(
                  `${detail.audit.code}-${tab}`,
                  tab === AuditTab.Opening ? "Tồn đầu ca" : "Tồn dự kiến",
                  `${tab === AuditTab.Opening ? "TỒN ĐẦU CA" : "TỒN DỰ KIẾN"} · ${detail.audit.code}`,
                  columns.map((c) => c.title),
                  rows.map((row) => columns.map((c) => row[c.key as keyof AuditLine])),
                ),
            },
          ]}
        />
        {tab === AuditTab.Expected && (
          <p className="border-b px-5 py-3 text-xs text-muted-foreground">
            Dự kiến = Đầu ca + Nhập + Trả lại − Bán thành công − Xuất ± Điều chỉnh đã duyệt.
          </p>
        )}
        <CommonTable
          columns={columns}
          data={rows}
          rowKey="id"
          minWidth={tab === AuditTab.Expected ? 1200 : 760}
          minHeight={300}
          onRowClick={setSelected}
          emptyText={
            detail
              ? "Không có hàng hóa phù hợp trong phiên này."
              : "Chọn phiên giao ca để xem danh sách hàng hóa."
          }
        />
      </Panel>
      <ViewSidebar
        open={!!selected}
        onOpenChange={(open) => !open && setSelected(null)}
        config={{
          title: selected?.productName ?? "Chi tiết EPC",
          subtitle: selected?.skuCode ?? "",
          data: {},
          content: (
            <CommonTable
              data={selectedTags}
              rowKey="id"
              minHeight={0}
              columns={[
                { key: "epc", title: "EPC", allowCopy: true, primary: true },
                { key: "lastSeenAt", title: "Lần đọc cuối", type: "datetime" },
                { key: "lastSeenLocation", title: "Vị trí" },
              ]}
              emptyText="Không có EPC ở mốc này."
            />
          ),
        }}
      />
    </>
  );
}
