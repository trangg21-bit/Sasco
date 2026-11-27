import { useMemo, useState } from "react";
import {
  CommonTable,
  FilterBar,
  ViewSidebar,
  type FilterValues,
  type TableColumn,
} from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import {
  AUDIT_HANDOVER_EPC_MAP,
  AUDIT_HANDOVER_MATCH_LABEL,
  AUDIT_REASON_LABEL,
  AuditDifferenceKind,
  AuditHandoverEpcState,
  AuditHandoverFilterKey,
  AuditHandoverMatch,
  AuditRead,
  AuditSnapshot,
  AuditStatus,
} from "@/constants/inventory-audit.constants";
import { cn } from "@/lib/utils";
import type { AuditDetail, AuditLine } from "@/types/inventory-audit.types";

type EpcState = (typeof AuditHandoverEpcState)[keyof typeof AuditHandoverEpcState];

interface HandoverSkuEpcRow {
  epc: string;
  state: EpcState;
  areaName: string;
  lastSeenAt: string | null;
  note: string;
}

interface AreaBreakdownRow {
  areaName: string;
  expected: number;
  actual: number | null;
  diff: number | null;
}

interface SkuIndexEntry {
  epcs: Set<string>;
  areas: Set<string>;
}

const UNASSIGNED_AREA = "Chưa gán khu vực";

const hasDiscrepancy = (line: AuditLine) =>
  line.differenceQuantity !== null && line.differenceQuantity !== 0;

function resolveSessionTags(detail: AuditDetail) {
  const handoverTags = detail.tags.filter((t) => t.snapshotKind === AuditSnapshot.Handover);
  if (detail.audit.status === AuditStatus.Closed && handoverTags.length > 0) {
    return handoverTags;
  }
  const expectedTags = detail.tags.filter((t) => t.snapshotKind === AuditSnapshot.Expected);
  if (expectedTags.length > 0) return expectedTags;
  return detail.tags.filter((t) => t.snapshotKind === AuditSnapshot.Opening);
}

function buildSkuIndex(detail: AuditDetail) {
  const index = new Map<string, SkuIndexEntry>();
  const allAreas = new Set<string>();
  const defaultArea = detail.audit.areaName ?? "";

  const ensure = (skuId: string) => {
    let entry = index.get(skuId);
    if (!entry) {
      entry = { epcs: new Set<string>(), areas: new Set<string>() };
      index.set(skuId, entry);
    }
    return entry;
  };

  for (const tag of resolveSessionTags(detail)) {
    const entry = ensure(tag.skuId);
    entry.epcs.add(tag.epc);
    const area = tag.lastSeenLocation || defaultArea;
    if (area) {
      entry.areas.add(area);
      allAreas.add(area);
    }
  }

  const runId = detail.audit.selectedRunId;
  for (const read of detail.reads) {
    if (runId && read.runId !== runId) continue;
    if (!read.skuId) continue;
    const entry = ensure(read.skuId);
    entry.epcs.add(read.epc);
    const area = read.areaName || defaultArea;
    if (area) {
      entry.areas.add(area);
      allAreas.add(area);
    }
  }

  for (const diff of detail.differences) {
    if (runId && diff.runId !== runId) continue;
    if (!diff.skuId) continue;
    const entry = ensure(diff.skuId);
    entry.epcs.add(diff.epc);
    const area = diff.areaName || diff.lastSeenLocation || defaultArea;
    if (area) {
      entry.areas.add(area);
      allAreas.add(area);
    }
  }

  return {
    index,
    areaOptions: [...allAreas].sort((a, b) => a.localeCompare(b, "vi")),
  };
}

function buildSkuDrawerDetail(detail: AuditDetail, line: AuditLine) {
  const defaultArea = detail.audit.areaName || UNASSIGNED_AREA;
  const runId = detail.audit.selectedRunId;
  const isClosed = detail.audit.status === AuditStatus.Closed;

  const expectedTags = detail.tags.filter(
    (t) => t.skuId === line.skuId && t.snapshotKind === AuditSnapshot.Expected,
  );
  const handoverTags = detail.tags.filter(
    (t) => t.skuId === line.skuId && t.snapshotKind === AuditSnapshot.Handover,
  );
  const baseTags =
    expectedTags.length > 0
      ? expectedTags
      : handoverTags.length > 0
        ? handoverTags
        : detail.tags.filter(
            (t) => t.skuId === line.skuId && t.snapshotKind === AuditSnapshot.Opening,
          );

  const reads = detail.reads.filter((r) => (!runId || r.runId === runId) && r.skuId === line.skuId);
  const diffs = detail.differences.filter(
    (d) => (!runId || d.runId === runId) && d.skuId === line.skuId,
  );

  const tagByEpc = new Map(baseTags.map((t) => [t.epc, t]));
  const readByEpc = new Map(reads.map((r) => [r.epc, r]));
  const diffByEpc = new Map(diffs.map((d) => [d.epc, d]));
  const handoverEpcs = new Set(handoverTags.map((t) => t.epc));
  const allEpcs = new Set<string>([
    ...baseTags.map((t) => t.epc),
    ...reads.map((r) => r.epc),
    ...diffs.map((d) => d.epc),
  ]);

  const hasScanResult = line.actualQuantity !== null || reads.length > 0 || diffs.length > 0;
  const epcRows: HandoverSkuEpcRow[] = [];

  for (const epc of [...allEpcs].sort()) {
    const tag = tagByEpc.get(epc);
    const read = readByEpc.get(epc);
    const diff = diffByEpc.get(epc);

    let state: EpcState = AuditHandoverEpcState.ExpectedOnly;
    if (diff) {
      if (diff.kind === AuditDifferenceKind.Missing) state = AuditHandoverEpcState.Missing;
      else if (diff.kind === AuditDifferenceKind.Unexpected) state = AuditHandoverEpcState.Extra;
      else state = AuditHandoverEpcState.WrongArea;
    } else if (read?.classification === AuditRead.Valid) {
      state = AuditHandoverEpcState.Matched;
    } else if (read && read.classification !== AuditRead.Sold) {
      state = AuditHandoverEpcState.WrongArea;
    } else if (isClosed && handoverEpcs.has(epc)) {
      state = AuditHandoverEpcState.Handover;
    } else if (!hasScanResult) {
      state = AuditHandoverEpcState.ExpectedOnly;
    }

    const areaName =
      tag?.lastSeenLocation ||
      diff?.areaName ||
      read?.areaName ||
      diff?.lastSeenLocation ||
      defaultArea;
    const lastSeenAt = read?.lastReadAt ?? diff?.lastSeenAt ?? tag?.lastSeenAt ?? null;
    const reasonText = diff?.reasonCode
      ? `${AUDIT_REASON_LABEL[diff.reasonCode]}${diff.reasonNote ? ` · ${diff.reasonNote}` : ""}`
      : diff?.reasonNote || "";

    epcRows.push({
      epc,
      state,
      areaName,
      lastSeenAt,
      note: reasonText || "—",
    });
  }

  const areaMap = new Map<string, { expected: number; actual: number }>();
  for (const row of epcRows) {
    let bucket = areaMap.get(row.areaName);
    if (!bucket) {
      bucket = { expected: 0, actual: 0 };
      areaMap.set(row.areaName, bucket);
    }
    if (
      row.state !== AuditHandoverEpcState.Extra &&
      row.state !== AuditHandoverEpcState.WrongArea
    ) {
      bucket.expected += 1;
    }
    if (
      row.state === AuditHandoverEpcState.Matched ||
      row.state === AuditHandoverEpcState.Extra ||
      (isClosed && row.state === AuditHandoverEpcState.Handover)
    ) {
      bucket.actual += 1;
    }
  }

  const areaBreakdown: AreaBreakdownRow[] = [...areaMap.entries()]
    .map(([areaName, counts]) => {
      const actual = hasScanResult ? counts.actual : null;
      return {
        areaName,
        expected: counts.expected,
        actual,
        diff: actual !== null ? actual - counts.expected : null,
      };
    })
    .sort(
      (a, b) =>
        Math.abs(b.diff ?? 0) - Math.abs(a.diff ?? 0) || a.areaName.localeCompare(b.areaName, "vi"),
    );

  return { epcRows, areaBreakdown };
}

function formatSignedDiff(value: number | null) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  const formatted = value > 0 ? `+${value.toLocaleString("vi-VN")}` : value.toLocaleString("vi-VN");
  return (
    <span
      className={cn(
        "num font-semibold",
        value < 0 ? "text-destructive" : value > 0 ? "text-warning" : "text-muted-foreground",
      )}
    >
      {formatted}
    </span>
  );
}

const epcColumns: TableColumn<HandoverSkuEpcRow>[] = [
  { key: "epc", title: "Mã EPC", primary: true, allowCopy: true },
  { key: "state", title: "Trạng thái", type: "status", statusMap: AUDIT_HANDOVER_EPC_MAP },
  { key: "areaName", title: "Quầy / Khu vực" },
  { key: "lastSeenAt", title: "Ghi nhận cuối", type: "datetime" },
  { key: "note", title: "Ghi chú", maxLength: 36 },
];

/**
 * Bảng chi tiết tồn bàn giao theo SKU kèm bộ lọc nhanh (chênh lệch, nhóm hàng, khu vực)
 * và drawer xem phân bổ theo từng quầy/kệ & danh sách mã EPC.
 */
export function HandoverStockTable({
  detail,
  scopedArea,
}: {
  detail: AuditDetail;
  scopedArea?: string;
}) {
  const [filters, setFilters] = useState<FilterValues>({});
  const [selected, setSelected] = useState<AuditLine | null>(null);

  const { index: skuIndex, areaOptions } = useMemo(() => buildSkuIndex(detail), [detail]);

  const groupOptions = useMemo(
    () =>
      [...new Set(detail.lines.map((l) => l.groupName).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "vi"))
        .map((value) => ({ value, label: value })),
    [detail.lines],
  );

  const totalSkuCount = detail.lines.length;
  const diffSkuCount = useMemo(() => detail.lines.filter(hasDiscrepancy).length, [detail.lines]);
  const matchedSkuCount = useMemo(
    () => detail.lines.filter((l) => l.differenceQuantity === 0).length,
    [detail.lines],
  );

  const rows = useMemo(() => {
    const q = String(filters[AuditHandoverFilterKey.Query] ?? "")
      .trim()
      .toLocaleLowerCase();
    const matchStatus = String(filters[AuditHandoverFilterKey.MatchStatus] ?? "");
    const groupName = String(filters[AuditHandoverFilterKey.GroupName] ?? "");
    const areaName = String(filters[AuditHandoverFilterKey.AreaName] ?? "");

    return detail.lines
      .filter((line) => {
        if (matchStatus === AuditHandoverMatch.DiffOnly && !hasDiscrepancy(line)) return false;
        if (matchStatus === AuditHandoverMatch.Missing && (line.differenceQuantity ?? 0) >= 0)
          return false;
        if (matchStatus === AuditHandoverMatch.Extra && (line.differenceQuantity ?? 0) <= 0)
          return false;
        if (matchStatus === AuditHandoverMatch.Matched && line.differenceQuantity !== 0) {
          return false;
        }
        if (groupName && line.groupName !== groupName) return false;
        const meta = skuIndex.get(line.skuId);
        if (areaName && !meta?.areas.has(areaName)) return false;
        if (q) {
          const textHit = [line.skuCode, line.productName, line.groupName].some((v) =>
            v.toLocaleLowerCase().includes(q),
          );
          const epcHit = meta
            ? [...meta.epcs].some((epc) => epc.toLocaleLowerCase().includes(q))
            : false;
          if (!textHit && !epcHit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aDiff = hasDiscrepancy(a) ? 0 : 1;
        const bDiff = hasDiscrepancy(b) ? 0 : 1;
        if (aDiff !== bDiff) return aDiff - bDiff;
        const magDiff = Math.abs(b.differenceQuantity ?? 0) - Math.abs(a.differenceQuantity ?? 0);
        if (magDiff !== 0) return magDiff;
        return a.skuCode.localeCompare(b.skuCode, "vi");
      });
  }, [detail.lines, filters, skuIndex]);

  const drawerDetail = useMemo(
    () => (selected ? buildSkuDrawerDetail(detail, selected) : null),
    [detail, selected],
  );

  const StockContainer = scopedArea ? "div" : Panel;
  const selectedBadge = selected ? (
    selected.differenceQuantity === null ? (
      <StatusBadge status="Chưa kiểm đếm" tone="neutral" />
    ) : selected.differenceQuantity === 0 ? (
      <StatusBadge status="Khớp sổ" tone="success" />
    ) : (
      <StatusBadge
        status={`Lệch ${selected.differenceQuantity > 0 ? `+${selected.differenceQuantity}` : selected.differenceQuantity}`}
        tone={selected.differenceQuantity < 0 ? "danger" : "warning"}
      />
    )
  ) : undefined;

  return (
    <>
      <StockContainer className={scopedArea ? "space-y-4" : "mt-4"}>
        <div
          className={
            scopedArea
              ? "flex flex-wrap items-center justify-between gap-3"
              : "flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          }
        >
          {!scopedArea && (
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {scopedArea ? `SKU tại ${scopedArea}` : "Chi tiết tồn bàn giao theo SKU"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Ưu tiên đưa SKU có chênh lệch lên đầu. Bấm vào một dòng để xem phân bổ theo quầy/kệ
                và mã EPC.
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge
              status={`Tổng: ${totalSkuCount.toLocaleString("vi-VN")} SKU`}
              tone="brand"
            />
            <StatusBadge
              status={`Có chênh lệch: ${diffSkuCount.toLocaleString("vi-VN")}`}
              tone={diffSkuCount > 0 ? "warning" : "neutral"}
            />
            <StatusBadge
              status={`Khớp sổ: ${matchedSkuCount.toLocaleString("vi-VN")}`}
              tone="success"
            />
          </div>
          {scopedArea && (
            <p className="text-xs text-muted-foreground">Chọn một sản phẩm để xem chi tiết EPC</p>
          )}
        </div>
        <FilterBar
          className={scopedArea ? "rounded-xl border border-border/60 bg-muted/20" : ""}
          filters={[
            {
              key: AuditHandoverFilterKey.Query,
              type: "text",
              placeholder: "Tìm SKU, tên hàng hoặc EPC",
            },
            {
              key: AuditHandoverFilterKey.MatchStatus,
              type: "select",
              placeholder: "Tất cả trạng thái",
              options: Object.entries(AUDIT_HANDOVER_MATCH_LABEL).map(([value, label]) => ({
                value,
                label,
              })),
            },
            {
              key: AuditHandoverFilterKey.GroupName,
              type: "select",
              placeholder: "Nhóm hàng",
              hidden: groupOptions.length === 0,
              options: groupOptions,
            },
            {
              key: AuditHandoverFilterKey.AreaName,
              type: "select",
              placeholder: "Quầy / Khu vực",
              hidden: !!scopedArea || areaOptions.length === 0,
              options: areaOptions.map((value) => ({ value, label: value })),
            },
          ]}
          onSearch={setFilters}
        />
        <div
          className={scopedArea ? "overflow-hidden rounded-xl border border-border/70" : undefined}
        >
          <CommonTable
            data={rows}
            params={filters}
            rowKey="id"
            minHeight={0}
            minWidth={960}
            onRowClick={setSelected}
            rowClassName={(row) =>
              hasDiscrepancy(row) ? "bg-warning-soft/35 hover:bg-warning-soft/55" : ""
            }
            emptyText="Không có SKU phù hợp với bộ lọc hiện tại."
            columns={[
              { key: "skuCode", title: "SKU", primary: true, allowCopy: true },
              { key: "productName", title: "Tên hàng" },
              {
                key: "groupName",
                title: "Nhóm hàng",
                render: (row) => row.groupName || "—",
              },
              { key: "expectedQuantity", title: "Dự kiến", type: "number" },
              { key: "actualQuantity", title: "Thực tế", type: "number" },
              {
                key: "differenceQuantity",
                title: "Thiếu",
                type: "number",
                render: (row) =>
                  row.differenceQuantity === null ? (
                    "—"
                  ) : (
                    <span
                      className={
                        row.differenceQuantity < 0
                          ? "font-semibold text-destructive"
                          : "text-muted-foreground"
                      }
                    >
                      {Math.max(0, -row.differenceQuantity)}
                    </span>
                  ),
              },
              {
                key: "extraQuantity",
                title: "Thừa",
                render: (row) =>
                  row.differenceQuantity === null ? (
                    "—"
                  ) : (
                    <span
                      className={
                        row.differenceQuantity > 0
                          ? "font-semibold text-warning"
                          : "text-muted-foreground"
                      }
                    >
                      {Math.max(0, row.differenceQuantity)}
                    </span>
                  ),
              },
              { key: "handoverQuantity", title: "Đã bàn giao", type: "number" },
            ]}
          />
        </div>
      </StockContainer>
      <ViewSidebar
        open={!!selected}
        onOpenChange={(open) => !open && setSelected(null)}
        config={{
          title: selected?.productName ?? "Chi tiết SKU bàn giao",
          subtitle: selected
            ? `${selected.skuCode}${selected.groupName ? ` · ${selected.groupName}` : ""}`
            : "",
          ...(selectedBadge ? { badge: selectedBadge } : {}),
          data: {},
          content: selected && drawerDetail && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Dự kiến</p>
                  <p className="num mt-0.5 text-base font-bold text-foreground">
                    {selected.expectedQuantity.toLocaleString("vi-VN")}
                  </p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Thực tế</p>
                  <p className="num mt-0.5 text-base font-bold text-foreground">
                    {selected.actualQuantity !== null
                      ? selected.actualQuantity.toLocaleString("vi-VN")
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Chênh lệch</p>
                  <div className="mt-0.5 text-base">
                    {formatSignedDiff(selected.differenceQuantity)}
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Đã bàn giao</p>
                  <p className="num mt-0.5 text-base font-bold text-foreground">
                    {selected.handoverQuantity !== null
                      ? selected.handoverQuantity.toLocaleString("vi-VN")
                      : "—"}
                  </p>
                </div>
              </div>

              {drawerDetail.areaBreakdown.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Phân bổ theo Quầy / Khu vực
                  </h4>
                  <div className="overflow-hidden rounded-xl border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 text-left text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 font-medium">Quầy / Khu vực</th>
                          <th className="px-3 py-2 text-right font-medium">Dự kiến</th>
                          <th className="px-3 py-2 text-right font-medium">Thực tế</th>
                          <th className="px-3 py-2 text-right font-medium">Chênh lệch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {drawerDetail.areaBreakdown.map((area) => (
                          <tr key={area.areaName}>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {area.areaName}
                            </td>
                            <td className="num px-3 py-2 text-right">
                              {area.expected.toLocaleString("vi-VN")}
                            </td>
                            <td className="num px-3 py-2 text-right">
                              {area.actual !== null ? area.actual.toLocaleString("vi-VN") : "—"}
                            </td>
                            <td className="px-3 py-2 text-right">{formatSignedDiff(area.diff)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Danh sách mã EPC ({drawerDetail.epcRows.length.toLocaleString("vi-VN")})
                </h4>
                <CommonTable
                  data={drawerDetail.epcRows}
                  rowKey="epc"
                  minHeight={0}
                  minWidth={620}
                  pageSize={10}
                  columns={epcColumns}
                  emptyText="Chưa có dữ liệu EPC cho SKU này trong phiên."
                />
              </div>
            </div>
          ),
        }}
      />
    </>
  );
}
