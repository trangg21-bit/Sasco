import { AuditRead, AuditSnapshot } from "@/constants/inventory-audit.constants";
import type { AuditDetail, AuditLine } from "@/types/inventory-audit.types";

export const UNASSIGNED_HANDOVER_AREA = "Chưa xác định quầy";

export interface HandoverAreaRow {
  areaName: string;
  expected: number;
  actual: number | null;
  missing: number | null;
  extra: number | null;
  missingSkus: number;
}

export interface HandoverSkuAreaRow extends AuditLine {
  areaName: string;
  epcs: string[];
}

export const formatHandoverDate = (value: string | null) =>
  value ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Bangkok" }) : "Chưa ghi nhận";

/** Allocate only quantities backed by complete EPC data; never guess a counter. */
export function buildHandoverReport(detail: AuditDetail) {
  const areas = new Map<string, HandoverAreaRow>();
  const skuAreas: HandoverSkuAreaRow[] = [];
  const completed = detail.lines.length > 0 && detail.lines.every((l) => l.actualQuantity !== null);
  const ensureArea = (name: string) => {
    let row = areas.get(name);
    if (!row) {
      row = {
        areaName: name,
        expected: 0,
        actual: completed ? 0 : null,
        missing: completed ? 0 : null,
        extra: completed ? 0 : null,
        missingSkus: 0,
      };
      areas.set(name, row);
    }
    return row;
  };
  for (const line of detail.lines) {
    const expectedTags = [
      ...new Map(
        detail.tags
          .filter((t) => t.skuId === line.skuId && t.snapshotKind === AuditSnapshot.Expected)
          .map((t) => [t.epc, t]),
      ).values(),
    ];
    const reads = [
      ...new Map(
        detail.reads
          .filter(
            (r) =>
              !!detail.audit.selectedRunId &&
              r.runId === detail.audit.selectedRunId &&
              r.skuId === line.skuId &&
              r.classification === AuditRead.Valid,
          )
          .map((r) => [r.epc, r]),
      ).values(),
    ];
    const perSku = new Map<string, { expected: number; actual: number; epcs: Set<string> }>();
    const add = (name: string, expected: number, actual: number, epc?: string) => {
      const counts = perSku.get(name) ?? { expected: 0, actual: 0, epcs: new Set<string>() };
      counts.expected += expected;
      counts.actual += actual;
      if (epc) counts.epcs.add(epc);
      perSku.set(name, counts);
    };
    // Both sides must be complete to compare at counter level. Otherwise retain
    // the SKU totals in an explicitly unassigned bucket, including historical data.
    if (
      expectedTags.length === line.expectedQuantity &&
      (line.actualQuantity === null || reads.length === line.actualQuantity)
    ) {
      for (const tag of expectedTags)
        add(
          tag.lastSeenLocation || detail.audit.areaName || UNASSIGNED_HANDOVER_AREA,
          1,
          0,
          tag.epc,
        );
      for (const read of reads) {
        const expectedTag = expectedTags.find((t) => t.epc === read.epc);
        // Attribute a counted expected EPC to its frozen expected counter.
        // Scan-location labels may be renamed or refer to the reader's area;
        // that alone is not evidence of a missing item at the original counter.
        add(
          expectedTag
            ? expectedTag.lastSeenLocation || detail.audit.areaName || UNASSIGNED_HANDOVER_AREA
            : read.areaName || detail.audit.areaName || UNASSIGNED_HANDOVER_AREA,
          0,
          1,
          read.epc,
        );
      }
    } else {
      add(
        detail.audit.areaName || UNASSIGNED_HANDOVER_AREA,
        line.expectedQuantity,
        line.actualQuantity ?? 0,
      );
    }
    for (const [name, counts] of perSku) {
      skuAreas.push({
        ...line,
        id: `${line.id}:${name}`,
        areaName: name,
        epcs:
          counts.epcs.size > 0
            ? [...counts.epcs]
            : [...new Set([...expectedTags.map((t) => t.epc), ...reads.map((r) => r.epc)])],
        expectedQuantity: counts.expected,
        actualQuantity: completed ? counts.actual : null,
        differenceQuantity: completed ? counts.actual - counts.expected : null,
        // Historical snapshots may lack enough detail to distribute handover stock.
        handoverQuantity:
          line.handoverQuantity === null
            ? null
            : line.handoverQuantity === line.expectedQuantity
              ? counts.expected
              : line.handoverQuantity === line.actualQuantity && completed
                ? counts.actual
                : null,
      });
      const area = ensureArea(name);
      area.expected += counts.expected;
      if (completed) {
        area.actual! += counts.actual;
        area.missing! += Math.max(0, counts.expected - counts.actual);
        area.extra! += Math.max(0, counts.actual - counts.expected);
        if (counts.actual < counts.expected) area.missingSkus += 1;
      }
    }
  }
  const rows = [...areas.values()].sort(
    (a, b) => (b.missing ?? 0) - (a.missing ?? 0) || a.areaName.localeCompare(b.areaName, "vi"),
  );
  return {
    areas: rows,
    skuAreas,
    completed,
    expected: detail.lines.reduce((n, l) => n + l.expectedQuantity, 0),
    actual: completed ? detail.lines.reduce((n, l) => n + l.actualQuantity!, 0) : null,
    missing: completed ? rows.reduce((n, r) => n + r.missing!, 0) : null,
    extra: completed ? rows.reduce((n, r) => n + r.extra!, 0) : null,
    matchedSkus: detail.lines.filter(
      (l) => l.actualQuantity !== null && l.actualQuantity === l.expectedQuantity,
    ).length,
    missingAreas: rows.filter(
      (r) => r.areaName !== UNASSIGNED_HANDOVER_AREA && (r.missing ?? 0) > 0,
    ).length,
    knownAreas: rows.filter((r) => r.areaName !== UNASSIGNED_HANDOVER_AREA).length,
    unassigned: rows.some((r) => r.areaName === UNASSIGNED_HANDOVER_AREA),
  };
}

/** A counter drill-down must use counter quantities and the same EPC allocation as its summary. */
export function scopeHandoverDetail(detail: AuditDetail, areaName: string): AuditDetail {
  const lines = buildHandoverReport(detail).skuAreas.filter((row) => row.areaName === areaName);
  const epcs = new Set(lines.flatMap((row) => row.epcs));
  return {
    ...detail,
    audit: { ...detail.audit, areaName },
    lines,
    tags: detail.tags.filter((tag) => epcs.has(tag.epc)),
    reads: detail.reads.filter(
      (read) => read.runId === detail.audit.selectedRunId && epcs.has(read.epc),
    ),
    differences: detail.differences.filter(
      (diff) => diff.runId === detail.audit.selectedRunId && epcs.has(diff.epc),
    ),
  };
}
