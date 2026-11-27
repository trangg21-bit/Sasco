import { AuditDifferenceKind, AuditRead } from "@/constants/inventory-audit.constants";
import type { AuditDetail, AuditDifference } from "@/types/inventory-audit.types";
import { buildHandoverReport, UNASSIGNED_HANDOVER_AREA } from "./handover-report";

const READ_ISSUE_KIND = {
  [AuditRead.Unknown]: AuditDifferenceKind.Unknown,
  [AuditRead.WrongLocation]: AuditDifferenceKind.WrongLocation,
  [AuditRead.InvalidStatus]: AuditDifferenceKind.InvalidStatus,
} as const;

interface EpcIssue {
  id: string;
  epc: string;
  skuId: string | null;
  areaName: string;
  kind: AuditDifference["kind"];
  status: AuditDifference["status"] | null;
  reasonCode: AuditDifference["reasonCode"];
  reasonNote: string;
}

interface ProductIssue {
  id: string;
  skuId: string | null;
  skuCode: string;
  productName: string;
  areaName: string;
  unitName: string;
  expected: number | null;
  actual: number | null;
  missing: number | null;
  extra: number | null;
  epcs: string[];
  issues: EpcIssue[];
}

export function buildHandoverProductIssues(detail: AuditDetail): ProductIssue[] {
  const rows: ProductIssue[] = buildHandoverReport(detail).skuAreas.map((line) => ({
    id: line.id,
    skuId: line.skuId,
    skuCode: line.skuCode,
    productName: line.productName,
    areaName: line.areaName,
    unitName: line.unitName,
    expected: line.expectedQuantity,
    actual: line.actualQuantity,
    missing: line.differenceQuantity === null ? null : Math.max(0, -line.differenceQuantity),
    extra: line.differenceQuantity === null ? null : Math.max(0, line.differenceQuantity),
    epcs: line.epcs,
    issues: [],
  }));
  const differences = detail.differences.filter(
    (d) => !!detail.audit.selectedRunId && d.runId === detail.audit.selectedRunId,
  );
  const issues: EpcIssue[] = differences.map((diff) => ({
    ...diff,
    areaName:
      diff.lastSeenLocation || diff.areaName || detail.audit.areaName || UNASSIGNED_HANDOVER_AREA,
  }));
  const seenEpcs = new Set(issues.map((issue) => issue.epc));
  for (const read of detail.reads) {
    if (
      !detail.audit.selectedRunId ||
      read.runId !== detail.audit.selectedRunId ||
      seenEpcs.has(read.epc) ||
      read.classification === AuditRead.Valid ||
      read.classification === AuditRead.Sold
    )
      continue;
    issues.push({
      id: `read:${read.id}`,
      epc: read.epc,
      skuId: read.skuId,
      areaName: read.areaName || detail.audit.areaName || UNASSIGNED_HANDOVER_AREA,
      kind: READ_ISSUE_KIND[read.classification],
      status: null,
      reasonCode: null,
      reasonNote: "Ngoại lệ ghi nhận từ lượt quét được chọn.",
    });
    seenEpcs.add(read.epc);
  }
  for (const issue of issues) {
    let row =
      rows.find((r) => r.skuId === issue.skuId && r.epcs.includes(issue.epc)) ??
      rows.find((r) => r.skuId === issue.skuId && r.areaName === issue.areaName);
    if (!row) {
      const line = detail.lines.find((l) => l.skuId === issue.skuId);
      const difference = differences.find((d) => d.epc === issue.epc);
      row = {
        id: issue.id,
        skuId: issue.skuId,
        skuCode: line?.skuCode || difference?.skuCode || "Chưa xác định",
        productName:
          line?.productName ||
          difference?.productName ||
          difference?.skuName ||
          "Sản phẩm chưa xác định",
        areaName: issue.areaName,
        unitName: line?.unitName || "—",
        expected: null,
        actual: null,
        missing: null,
        extra: null,
        epcs: [],
        issues: [],
      };
      rows.push(row);
    }
    row.issues.push(issue);
  }
  return rows
    .filter((row) => (row.missing ?? 0) > 0 || (row.extra ?? 0) > 0 || row.issues.length > 0)
    .sort(
      (a, b) => (b.missing ?? 0) - (a.missing ?? 0) || a.skuCode.localeCompare(b.skuCode, "vi"),
    );
}
