import { useState } from "react";
import { CommonTable, ViewSidebar } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import {
  AUDIT_DIFFERENCE_MAP,
  AUDIT_KIND_LABEL,
  AUDIT_REASON_LABEL,
  AuditDifferenceKind,
} from "@/constants/inventory-audit.constants";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { buildHandoverProductIssues } from "../handover-discrepancies";

const number = (value: number | null) => (value === null ? "—" : value.toLocaleString("vi-VN"));

export function HandoverDiscrepancyTable({ detail }: { detail: AuditDetail }) {
  const rows = buildHandoverProductIssues(detail);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.id === selectedId);
  return (
    <>
      <Panel className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
          <div>
            <h3 className="font-semibold">Sản phẩm sai lệch</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Toàn phiên: hàng thiếu, thừa và ngoại lệ RFID. Bấm một dòng để xem EPC, nguyên nhân và
              tình trạng xử lý.
            </p>
          </div>
          <StatusBadge
            status={`${rows.length} dòng sai lệch`}
            tone={rows.length ? "warning" : "neutral"}
          />
        </div>
        <CommonTable
          data={rows}
          rowKey="id"
          minHeight={0}
          minWidth={1050}
          onRowClick={(row) => setSelectedId(row.id)}
          columns={[
            { key: "skuCode", title: "SKU", primary: true },
            { key: "productName", title: "Tên sản phẩm" },
            { key: "areaName", title: "Quầy / khu vực" },
            { key: "unitName", title: "ĐVT" },
            {
              key: "expected",
              title: "Dự kiến",
              render: (r) => number(r.expected),
              align: "right",
            },
            { key: "actual", title: "Thực đếm", render: (r) => number(r.actual), align: "right" },
            {
              key: "missing",
              title: "Thiếu",
              render: (r) => (
                <span
                  className={r.missing ? "font-semibold text-destructive" : "text-muted-foreground"}
                >
                  {number(r.missing)}
                </span>
              ),
              align: "right",
            },
            {
              key: "extra",
              title: "Thừa",
              render: (r) => (
                <span className={r.extra ? "font-semibold text-warning" : "text-muted-foreground"}>
                  {number(r.extra)}
                </span>
              ),
              align: "right",
            },
            {
              key: "kind",
              title: "Loại sai lệch",
              render: (r) =>
                [
                  ...new Set([
                    ...(r.missing ? [AUDIT_KIND_LABEL[AuditDifferenceKind.Missing]] : []),
                    ...(r.extra ? [AUDIT_KIND_LABEL[AuditDifferenceKind.Unexpected]] : []),
                    ...r.issues.map((issue) => AUDIT_KIND_LABEL[issue.kind]),
                  ]),
                ].join(" · "),
            },
          ]}
          emptyText="Chưa ghi nhận sản phẩm sai lệch. Phiên chưa kiểm đếm xong chưa thể kết luận đủ / thiếu."
        />
      </Panel>
      <ViewSidebar
        open={!!selected}
        onOpenChange={(open) => !open && setSelectedId(null)}
        config={{
          title: selected?.productName ?? "Chi tiết sai lệch",
          subtitle: selected ? `${selected.skuCode} · ${selected.areaName}` : "",
          data: {},
          content: selected && (
            <div className="space-y-4">
              <p className="text-sm">
                Dự kiến: <strong>{number(selected.expected)}</strong> · Thực đếm:{" "}
                <strong>{number(selected.actual)}</strong> · Thiếu:{" "}
                <strong>{number(selected.missing)}</strong> · Thừa:{" "}
                <strong>{number(selected.extra)}</strong>
              </p>
              <CommonTable
                data={selected.issues}
                rowKey="id"
                minHeight={0}
                minWidth={660}
                columns={[
                  { key: "epc", title: "EPC", allowCopy: true },
                  { key: "kind", title: "Loại", valueMap: AUDIT_KIND_LABEL },
                  {
                    key: "status",
                    title: "Xử lý",
                    render: (issue) =>
                      issue.status ? (
                        <StatusBadge
                          status={AUDIT_DIFFERENCE_MAP[issue.status].label}
                          tone={AUDIT_DIFFERENCE_MAP[issue.status].tone}
                        />
                      ) : (
                        "Chưa ghi nhận"
                      ),
                  },
                  {
                    key: "reasonCode",
                    title: "Nguyên nhân",
                    render: (issue) =>
                      issue.reasonCode ? AUDIT_REASON_LABEL[issue.reasonCode] : "Chưa ghi nhận",
                  },
                  { key: "reasonNote", title: "Ghi chú" },
                ]}
                emptyText="Có chênh lệch số lượng nhưng chưa có hồ sơ sai lệch EPC tương ứng."
              />
            </div>
          ),
        }}
      />
    </>
  );
}
