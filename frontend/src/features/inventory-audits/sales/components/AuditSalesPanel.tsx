import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { CommonTable, FilterBar, type FilterValues, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { AuditBucket } from "@/constants/inventory-audit.constants";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { formatHandoverDate } from "../../handover/handover-report";
import { downloadAuditTableExcel } from "../../shared/audit-export";

export function AuditSalesPanel({ detail }: { detail?: AuditDetail }) {
  const [filters, setFilters] = useState<FilterValues>({});
  const q = String(filters["q"] ?? "").toLocaleLowerCase();
  const rows = (detail?.movements ?? [])
    .filter((m) => m.bucket === AuditBucket.Sale)
    .map((m) => ({
      ...m,
      skuCode: detail?.lines.find((l) => l.skuId === m.skuId)?.skuCode ?? m.skuId,
      productName: detail?.lines.find((l) => l.skuId === m.skuId)?.productName ?? "",
      quantity: Math.abs(m.quantityChange),
      epcs: (detail?.movementTags ?? [])
        .filter((t) => t.movementSnapshotId === m.id)
        .map((t) => t.epc)
        .join(", "),
    }))
    .filter((m) =>
      [m.documentCode, m.skuCode, m.productName, m.epcs].some((v) =>
        v.toLocaleLowerCase().includes(q),
      ),
    );
  const columns: TableColumn<(typeof rows)[number]>[] = [
    { key: "documentCode", title: "Đơn bán", primary: true },
    { key: "effectiveAt", title: "Thanh toán thành công", type: "datetime" },
    { key: "skuCode", title: "SKU" },
    { key: "productName", title: "Tên hàng" },
    { key: "quantity", title: "Đã bán", type: "number" },
    { key: "counterCode", title: "Quầy" },
    { key: "operatorName", title: "Người ghi nhận" },
    { key: "sourceSystem", title: "Nguồn" },
    { key: "epcs", title: "EPC", maxLength: 40, allowCopy: true },
  ];
  return (
    <Panel>
      <FilterBar
        filters={[{ key: "q", type: "text", placeholder: "Tìm đơn bán, SKU, tên hàng, EPC" }]}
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
                `${detail.audit.code}-hang-ban`,
                "Hàng đã bán",
                `DANH SÁCH HÀNG ĐÃ BÁN TRONG CA · ${detail.audit.code}`,
                columns.map((c) => c.title),
                rows.map((row) =>
                  columns.map((c) =>
                    c.key === "effectiveAt"
                      ? formatHandoverDate(row.effectiveAt)
                      : row[c.key as keyof typeof row],
                  ),
                ),
              ),
          },
        ]}
      />
      <p className="border-b px-5 py-3 text-xs text-muted-foreground">
        Chỉ gồm giao dịch đã thành công và có hiệu lực trước thời điểm chốt. Hàng đã bán còn tại
        quầy không được tính lại vào tồn.
      </p>
      <CommonTable
        data={rows}
        columns={columns}
        rowKey="id"
        minWidth={1050}
        minHeight={300}
        emptyText={
          detail
            ? "Chưa có giao dịch bán thành công trong khoảng thời gian của phiên."
            : "Chọn phiên giao ca để xem hàng đã bán."
        }
      />
    </Panel>
  );
}
