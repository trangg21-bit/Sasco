import type { ReactNode } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Boxes,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  History,
  Layers,
  PackageCheck,
  PackageMinus,
  Receipt,
  ScanBarcode,
  ScanLine,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { KpiCard, KpiRow, type KpiTone } from "@/components/app/KpiCard";
import { formatDateValue } from "@/components/common/CommonTable";
import {
  AuditAdjustment,
  AuditBucket,
  AuditDifferenceKind,
  AuditDifferenceStatus,
  AuditOpeningSource,
  AuditRead,
  AuditSnapshot,
  AuditStatus,
  AuditTab,
  type AuditWorkspaceTab,
} from "@/constants/inventory-audit.constants";
import { fmtVnd } from "@/lib/format";
import type { AuditDetail } from "@/types/inventory-audit.types";

type SummaryItem = {
  icon: typeof Boxes;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: KpiTone;
};

function openingCards(detail: AuditDetail | undefined): SummaryItem[] {
  const lines = (detail?.lines ?? []).filter((l) => l.openingQuantity > 0);
  const openingQty = lines.reduce((sum, l) => sum + l.openingQuantity, 0);
  const groupCount = new Set(lines.map((l) => l.groupName).filter(Boolean)).size;
  const rfidCount = (detail?.tags ?? []).filter((t) => t.snapshotKind === AuditSnapshot.Opening).length;
  const sourceLabel = !detail
    ? "Chưa bắt đầu"
    : detail.audit.openingSource === AuditOpeningSource.Previous
      ? "Bàn giao ca trước"
      : "Chụp tồn khởi tạo";

  return [
    {
      icon: Boxes,
      label: "Tổng tồn đầu ca",
      value: detail ? openingQty.toLocaleString("vi-VN") : "Chưa bắt đầu",
      hint: detail ? "Số lượng bàn giao đầu ca" : undefined,
      tone: "brand",
    },
    {
      icon: Layers,
      label: "Số SKU đầu ca",
      value: detail ? lines.length.toLocaleString("vi-VN") : "0",
      hint: detail ? `${groupCount.toLocaleString("vi-VN")} nhóm hàng` : undefined,
      tone: "brand",
    },
    {
      icon: ScanBarcode,
      label: "Tổng mã RFID đầu ca",
      value: detail ? rfidCount.toLocaleString("vi-VN") : "0",
      hint: detail ? "Tem EPC gắn với tồn đầu ca" : undefined,
      tone: "brand",
    },
    {
      icon: History,
      label: "Nguồn tồn đầu ca",
      value: sourceLabel,
      hint: detail?.audit.startedAt ? `Bắt đầu: ${formatDateValue(detail.audit.startedAt, true)}` : undefined,
      tone: "success",
    },
  ];
}

function salesCards(detail: AuditDetail | undefined): SummaryItem[] {
  const saleMovements = (detail?.movements ?? []).filter((m) => m.bucket === AuditBucket.Sale);
  const orderCount =
    detail?.salesSummary?.orderCount ??
    new Set(saleMovements.map((m) => m.documentCode || m.sourceId || m.id)).size;
  const itemCount =
    detail?.salesSummary?.itemCount ??
    saleMovements.reduce((sum, m) => sum + Math.abs(m.quantityChange), 0);
  const revenue = detail?.salesSummary?.revenue ?? 0;
  const soldSkus = new Set(saleMovements.map((m) => m.skuId)).size;
  const avgOrder = orderCount > 0 ? Math.round(revenue / orderCount) : 0;

  return [
    {
      icon: Banknote,
      label: "Doanh thu trong ca",
      value: detail ? fmtVnd(revenue) : "Chưa bắt đầu",
      hint: detail ? "Từ các giao dịch thành công" : undefined,
      tone: "success",
    },
    {
      icon: Receipt,
      label: "Số đơn bán",
      value: detail ? orderCount.toLocaleString("vi-VN") : "0",
      hint: detail ? "Đơn thanh toán hợp lệ" : undefined,
      tone: "brand",
    },
    {
      icon: PackageCheck,
      label: "Sản phẩm đã bán",
      value: detail ? itemCount.toLocaleString("vi-VN") : "0",
      hint: detail ? `${soldSkus.toLocaleString("vi-VN")} SKU phát sinh bán` : undefined,
      tone: "brand",
    },
    {
      icon: Calculator,
      label: "Giá trị TB / đơn",
      value: detail ? fmtVnd(avgOrder) : "0 ₫",
      hint:
        detail && orderCount > 0
          ? `${(itemCount / orderCount).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} SP / đơn`
          : undefined,
      tone: "brand",
    },
  ];
}

function expectedCards(detail: AuditDetail | undefined): SummaryItem[] {
  const lines = detail?.lines ?? [];
  const openingQty = lines.reduce((sum, l) => sum + l.openingQuantity, 0);
  const receiptQty = lines.reduce((sum, l) => sum + l.receiptQuantity, 0);
  const returnQty = lines.reduce((sum, l) => sum + l.returnQuantity, 0);
  const inboundQty = receiptQty + returnQty;
  const soldQty = lines.reduce((sum, l) => sum + l.soldQuantity, 0);
  const issueQty = lines.reduce((sum, l) => sum + l.issueQuantity, 0);
  const outboundQty = soldQty + issueQty;
  const adjQty = lines.reduce((sum, l) => sum + l.adjustmentQuantity, 0);
  const expectedQty = lines.reduce((sum, l) => sum + l.expectedQuantity, 0);
  const expectedSkus = lines.filter((l) => l.expectedQuantity > 0).length;

  return [
    {
      icon: Boxes,
      label: "Tồn đầu ca",
      value: detail ? openingQty.toLocaleString("vi-VN") : "Chưa bắt đầu",
      hint: detail ? "Mốc đầu ca làm việc" : undefined,
      tone: "brand",
    },
    {
      icon: ArrowDownToLine,
      label: "Nhập / Trả lại (+)",
      value: detail ? `+${inboundQty.toLocaleString("vi-VN")}` : "0",
      hint: detail ? `Nhập ${receiptQty.toLocaleString("vi-VN")} · Trả ${returnQty.toLocaleString("vi-VN")}` : undefined,
      tone: "success",
    },
    {
      icon: ArrowUpFromLine,
      label: "Bán & Xuất (−)",
      value: detail ? `-${outboundQty.toLocaleString("vi-VN")}` : "0",
      hint: detail
        ? `Bán ${soldQty.toLocaleString("vi-VN")} · Xuất ${issueQty.toLocaleString("vi-VN")}${
            adjQty !== 0 ? ` · ĐC ${adjQty > 0 ? `+${adjQty}` : adjQty}` : ""
          }`
        : undefined,
      tone: "warning",
    },
    {
      icon: ClipboardCheck,
      label: "Tồn dự kiến cuối ca",
      value: detail ? expectedQty.toLocaleString("vi-VN") : "Chưa bắt đầu",
      hint: detail ? `${expectedSkus.toLocaleString("vi-VN")} SKU còn tồn dự kiến` : undefined,
      tone: "brand",
    },
  ];
}

function scanCards(detail: AuditDetail | undefined): SummaryItem[] {
  const a = detail?.audit;
  const run = a ? (detail.runs.find((r) => r.id === a.selectedRunId) ?? detail.runs[0]) : undefined;
  const reads = run ? (detail?.reads.filter((r) => r.runId === run.id) ?? []) : [];
  const expectedQty = (detail?.lines ?? []).reduce((sum, l) => sum + l.expectedQuantity, 0);
  const validCount =
    a?.status === AuditStatus.Counting
      ? reads.filter((r) => r.classification === AuditRead.Valid).length
      : (detail?.lines ?? []).reduce((sum, l) => sum + (l.actualQuantity ?? 0), 0);
  const finished = Boolean(run?.finishedAt);
  const missingDiffs = run
    ? (detail?.differences.filter((d) => d.runId === run.id && d.kind === AuditDifferenceKind.Missing).length ?? 0)
    : 0;
  const missingCount = finished ? missingDiffs : Math.max(0, expectedQty - validCount);
  const abnormalCount = reads.filter((r) => r.classification !== AuditRead.Valid).length;
  const soldReadCount = reads.filter((r) => r.classification === AuditRead.Sold).length;
  const otherAbnormal = abnormalCount - soldReadCount;
  const matchPct = expectedQty > 0 ? Math.round((validCount / expectedQty) * 100) : 0;

  return [
    {
      icon: ScanLine,
      label: "Thực tế hợp lệ",
      value: a?.selectedRunId ? validCount.toLocaleString("vi-VN") : "Chưa quét",
      hint:
        a?.selectedRunId && expectedQty > 0
          ? `Khớp ${matchPct}% dự kiến (${expectedQty.toLocaleString("vi-VN")})`
          : undefined,
      tone: "success",
    },
    {
      icon: PackageMinus,
      label: "Thiếu so với dự kiến",
      value: a?.selectedRunId ? missingCount.toLocaleString("vi-VN") : "Chưa quét",
      hint: a?.selectedRunId ? "EPC dự kiến chưa quét thấy" : undefined,
      tone: "danger",
    },
    {
      icon: TriangleAlert,
      label: "EPC bất thường khi quét",
      value: a?.selectedRunId ? abnormalCount.toLocaleString("vi-VN") : "0",
      hint: a?.selectedRunId ? `Đã bán: ${soldReadCount} · Lạ/Khác: ${otherAbnormal}` : undefined,
      tone: "warning",
    },
    {
      icon: Activity,
      label: "Lượt quét hiện tại",
      value: run ? `Lần #${run.runNo}` : "Chưa bắt đầu",
      hint: run
        ? `${run.finishedAt ? "Đã hoàn tất" : "Đang quét"} · ${reads.length.toLocaleString("vi-VN")} EPC`
        : undefined,
      tone: "brand",
    },
  ];
}

function differencesCards(detail: AuditDetail | undefined): SummaryItem[] {
  const runId = detail?.audit.selectedRunId;
  const diffs = runId ? (detail?.differences.filter((d) => d.runId === runId) ?? []) : [];
  const missingCount = diffs.filter((d) => d.kind === AuditDifferenceKind.Missing).length;
  const otherCount = diffs.length - missingCount;
  const pendingCount = diffs.filter(
    (d) => d.status === AuditDifferenceStatus.Open || d.status === AuditDifferenceStatus.Recount,
  ).length;
  const recountCount = diffs.filter((d) => d.status === AuditDifferenceStatus.Recount).length;
  const doneCount = diffs.length - pendingCount;
  const adjustments = detail?.adjustments ?? [];
  const appliedCount = adjustments.filter((a) => a.status === AuditAdjustment.Applied).length;
  const waitingAdj = adjustments.filter(
    (a) => a.status === AuditAdjustment.Pending || a.status === AuditAdjustment.Approved,
  ).length;

  return [
    {
      icon: TriangleAlert,
      label: "Tổng sai lệch",
      value: runId ? diffs.length.toLocaleString("vi-VN") : "0",
      hint: runId ? `${missingCount} thiếu · ${otherCount} thừa/bất thường` : undefined,
      tone: "brand",
    },
    {
      icon: Clock3,
      label: "Chưa xử lý / Quét lại",
      value: runId ? pendingCount.toLocaleString("vi-VN") : "0",
      hint: runId ? `${recountCount} dòng cần quét lại` : undefined,
      tone: "danger",
    },
    {
      icon: CheckCircle2,
      label: "Đã xử lý xong",
      value: runId ? doneCount.toLocaleString("vi-VN") : "0",
      hint:
        runId && diffs.length > 0
          ? `Hoàn tất ${Math.round((doneCount / diffs.length) * 100)}% sai lệch`
          : undefined,
      tone: "success",
    },
    {
      icon: SlidersHorizontal,
      label: "Đề nghị điều chỉnh",
      value: adjustments.length.toLocaleString("vi-VN"),
      hint: detail ? `Đã cập nhật: ${appliedCount} · Chờ duyệt: ${waitingAdj}` : undefined,
      tone: "warning",
    },
  ];
}

const builders: Record<AuditWorkspaceTab, (detail: AuditDetail | undefined) => SummaryItem[]> = {
  [AuditTab.Opening]: openingCards,
  [AuditTab.Sales]: salesCards,
  [AuditTab.Expected]: expectedCards,
  [AuditTab.Scan]: scanCards,
  [AuditTab.Differences]: differencesCards,
};

/** Dải 4 KPI summary chuyên biệt theo tab đang chọn trong màn Kiểm kê & đối chiếu. */
export function WorkspaceTabSummary({
  tab,
  detail,
}: {
  tab: AuditWorkspaceTab;
  detail: AuditDetail | undefined;
}) {
  const items = builders[tab](detail);
  return (
    <KpiRow className="grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((item) => (
        <KpiCard
          key={item.label}
          size="sm"
          icon={item.icon}
          label={item.label}
          value={item.value}
          hint={item.hint}
          tone={item.tone ?? "brand"}
        />
      ))}
    </KpiRow>
  );
}

