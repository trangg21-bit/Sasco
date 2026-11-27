import type { Tone } from "@/components/app/StatusBadge";
import { AppRoute } from "@/lib/admin-api";

export const AuditStatus = {
  Scheduled: "scheduled",
  Working: "working",
  Draft: "draft",
  Counting: "counting",
  Reconciling: "reconciling",
  Counted: "counted",
  Closed: "closed",
  Cancelled: "cancelled",
} as const;
export const AuditTab = {
  Workspace: "workspace",
  Opening: "opening",
  Sales: "sales",
  Expected: "expected",
  Scan: "scan",
  Differences: "differences",
  Handover: "handover",
} as const;
export type AuditScreen = (typeof AuditTab)[keyof typeof AuditTab];
export type AuditWorkspaceTab =
  | typeof AuditTab.Opening
  | typeof AuditTab.Sales
  | typeof AuditTab.Expected
  | typeof AuditTab.Scan
  | typeof AuditTab.Differences;
export const AUDIT_WORKSPACE_TABS = [
  { tab: AuditTab.Opening, label: "Tồn đầu ca" },
  { tab: AuditTab.Sales, label: "Hàng bán trong ca" },
  { tab: AuditTab.Expected, label: "Tồn dự kiến cuối ca" },
  { tab: AuditTab.Scan, label: "Quét tồn thực tế cuối ca" },
  { tab: AuditTab.Differences, label: "Xử lý sai lệch" },
] as const;
const WORKSPACE_TAB_SET = new Set<string>(AUDIT_WORKSPACE_TABS.map((t) => t.tab));
export const AuditSearchKey = { Session: "auditId", Tab: "tab" } as const;
export type AuditSearch = { auditId?: string | undefined; tab?: AuditWorkspaceTab | undefined };
export const validateAuditSearch = (search: Record<string, unknown>): AuditSearch => {
  const session = search[AuditSearchKey.Session];
  const tab = search[AuditSearchKey.Tab];
  return {
    auditId: typeof session === "string" && session.trim() ? session.trim() : undefined,
    tab:
      typeof tab === "string" && WORKSPACE_TAB_SET.has(tab)
        ? (tab as AuditWorkspaceTab)
        : undefined,
  };
};
export const AUDIT_SCREENS = [
  {
    screen: AuditTab.Workspace,
    to: AppRoute.InventoryAuditWorkspace,
    label: "Kiểm kê & đối chiếu",
  },
  { screen: AuditTab.Handover, to: AppRoute.InventoryAuditHandover, label: "Báo cáo bàn giao ca" },
] as const;
export const AuditSnapshot = {
  Opening: "opening",
  Expected: "expected",
  Handover: "handover",
} as const;
export const AuditScanStatus = {
  Scanning: "scanning",
  Paused: "paused",
  Completed: "completed",
  Discarded: "discarded",
} as const;
export const AuditRead = {
  Valid: "valid",
  Sold: "sold",
  Unknown: "unknown",
  WrongLocation: "wrong_location",
  InvalidStatus: "invalid_status",
} as const;
export const AuditDifferenceStatus = {
  Open: "open",
  Recount: "recount",
  Resolved: "resolved",
  Accepted: "accepted",
} as const;
export const AuditDifferenceKind = {
  Missing: "missing",
  Unexpected: "unexpected",
  WrongLocation: "wrong_location",
  Unknown: "unknown",
  InvalidStatus: "invalid_status",
} as const;
export const AuditAdjustment = {
  Pending: "pending",
  Approved: "approved",
  Rejected: "rejected",
  Applied: "applied",
} as const;
export const AuditBasis = { System: "system", AdjustedActual: "adjusted_actual" } as const;
export const AuditConfirmation = { Giver: "giver", Receiver: "receiver" } as const;
export const AuditDecision = { Approve: "approve", Reject: "reject" } as const;
export const AuditReason = {
  MissedRead: "missed_read",
  UnpaidExit: "unpaid_exit",
  WrongLocation: "wrong_location",
  LateTransaction: "late_transaction",
  DamagedTag: "damaged_tag",
  UnknownTag: "unknown_tag",
  Other: "other",
} as const;
export const AuditEvidence = {
  GateAlert: "gate_alert",
  Sale: "sale",
  Receipt: "receipt",
  Note: "note",
} as const;
export const AuditBucket = {
  Receipt: "receipt",
  Return: "return",
  Sale: "sale",
  Issue: "issue",
  Adjustment: "adjustment",
} as const;
export const AuditOpeningSource = {
  Initial: "initial_snapshot",
  Previous: "previous_handover",
} as const;
export const AuditApi = {
  Root: "/inventory-audits",
  Options: "options",
  Areas: "areas",
  Sources: "source-events",
  Locations: "locations",
} as const;
export const AuditAction = {
  StartShift: "start-shift",
  Snapshot: "snapshot",
  StartScan: "scan-runs",
  Reads: "reads",
  Complete: "complete-scan",
  Resolve: "resolve",
  Evidence: "evidence",
  Adjust: "adjustments",
  Review: "review-adjustment",
  Count: "count",
  Confirm: "confirm",
  Close: "close",
  Cancel: "cancel",
} as const;
export const AuditQuery = {
  Root: "inventory-audits",
  Options: "options",
  Detail: "detail",
  Sessions: "sessions",
} as const;
export const AuditDialog = {
  Create: "create",
  Area: "area",
  Location: "location",
  Cancel: "cancel",
  Resolve: "resolve",
  Evidence: "evidence",
  Adjust: "adjust",
  Close: "close",
} as const;

export const AuditHandoverFilterKey = {
  Query: "q",
  MatchStatus: "matchStatus",
  GroupName: "groupName",
  AreaName: "areaName",
} as const;
export const AuditHandoverMatch = {
  DiffOnly: "diff_only",
  Matched: "matched",
  Missing: "missing",
  Extra: "extra",
} as const;
export const AUDIT_HANDOVER_MATCH_LABEL = {
  [AuditHandoverMatch.DiffOnly]: "Có chênh lệch (lệch ≠ 0)",
  [AuditHandoverMatch.Matched]: "Đã khớp sổ",
  [AuditHandoverMatch.Missing]: "Có hàng thiếu",
  [AuditHandoverMatch.Extra]: "Có hàng thừa",
} as const;
export const AuditHandoverEpcState = {
  Matched: "matched",
  Missing: "missing",
  Extra: "extra",
  WrongArea: "wrong_area",
  ExpectedOnly: "expected_only",
  Handover: "handover",
} as const;

const status = (label: string, tone: Tone) => ({ label, tone });
export const AUDIT_HANDOVER_EPC_MAP = {
  [AuditHandoverEpcState.Matched]: status("Khớp thực tế", "success"),
  [AuditHandoverEpcState.Missing]: status("Thiếu so với dự kiến", "danger"),
  [AuditHandoverEpcState.Extra]: status("Dư / Ngoài dự kiến", "warning"),
  [AuditHandoverEpcState.WrongArea]: status("Sai khu vực / trạng thái", "warning"),
  [AuditHandoverEpcState.ExpectedOnly]: status("Dự kiến cuối ca", "brand"),
  [AuditHandoverEpcState.Handover]: status("Đã bàn giao", "success"),
};
export const AUDIT_STATUS_MAP = {
  [AuditStatus.Scheduled]: status("Chưa bắt đầu", "neutral"),
  [AuditStatus.Working]: status("Đang làm việc", "brand"),
  [AuditStatus.Draft]: status("Đã chụp tồn · Chưa quét", "neutral"),
  [AuditStatus.Counting]: status("Đang quét", "brand"),
  [AuditStatus.Reconciling]: status("Đang đối chiếu", "warning"),
  [AuditStatus.Counted]: status("Đã kiểm đếm", "brand"),
  [AuditStatus.Closed]: status("Đã giao ca", "success"),
  [AuditStatus.Cancelled]: status("Đã hủy", "danger"),
};
export const AUDIT_READ_MAP = {
  [AuditRead.Valid]: status("Hợp lệ", "success"),
  [AuditRead.Sold]: status("Đã bán · không tính tồn", "neutral"),
  [AuditRead.Unknown]: status("EPC lạ", "danger"),
  [AuditRead.WrongLocation]: status("Sai khu vực", "warning"),
  [AuditRead.InvalidStatus]: status("Trạng thái không hợp lệ", "warning"),
};
export const AUDIT_DIFFERENCE_MAP = {
  [AuditDifferenceStatus.Open]: status("Chưa xử lý", "warning"),
  [AuditDifferenceStatus.Recount]: status("Cần quét lại", "warning"),
  [AuditDifferenceStatus.Accepted]: status("Đã xác nhận nguyên nhân", "success"),
  [AuditDifferenceStatus.Resolved]: status("Đã xử lý", "success"),
};
export const AUDIT_ADJUSTMENT_MAP = {
  [AuditAdjustment.Pending]: status("Chờ duyệt", "warning"),
  [AuditAdjustment.Approved]: status("Đã duyệt", "brand"),
  [AuditAdjustment.Rejected]: status("Từ chối", "danger"),
  [AuditAdjustment.Applied]: status("Đã cập nhật tồn", "success"),
};
export const AUDIT_KIND_LABEL = {
  [AuditDifferenceKind.Missing]: "Thiếu",
  [AuditDifferenceKind.Unexpected]: "Ngoài dự kiến",
  [AuditDifferenceKind.WrongLocation]: "Sai khu vực",
  [AuditDifferenceKind.Unknown]: "EPC lạ",
  [AuditDifferenceKind.InvalidStatus]: "Tem không hợp lệ",
};
export const AUDIT_REASON_LABEL = {
  [AuditReason.MissedRead]: "Chưa đọc được tem",
  [AuditReason.UnpaidExit]: "Mang ra chưa thanh toán",
  [AuditReason.WrongLocation]: "Sai vị trí",
  [AuditReason.LateTransaction]: "Giao dịch đồng bộ muộn",
  [AuditReason.DamagedTag]: "Tem hỏng",
  [AuditReason.UnknownTag]: "Tem ngoài hệ thống",
  [AuditReason.Other]: "Nguyên nhân khác",
};
export const AuditEventType = {
  ShiftStarted: "shift_started",
  Created: "created",
  SnapshotTaken: "snapshot_taken",
  ScanStarted: "scan_started",
  ScanCompleted: "scan_completed",
  Reconciled: "reconciled",
  DiscrepancyResolved: "discrepancy_resolved",
  AdjustmentReviewed: "adjustment_reviewed",
  AdjustmentApplied: "adjustment_applied",
  Counted: "counted",
  Closed: "closed",
  Cancelled: "cancelled",
  HandoverConfirmed: "handover_confirmed",
} as const;
export const AUDIT_EVENT_LABEL: Record<string, string> = {
  [AuditEventType.ShiftStarted]: "Bắt đầu ca và nhận tồn đầu ca",
  [AuditEventType.Created]: "Tạo phiên",
  [AuditEventType.SnapshotTaken]: "Chụp tồn hệ thống",
  [AuditEventType.ScanStarted]: "Bắt đầu lượt quét",
  [AuditEventType.ScanCompleted]: "Kết thúc lượt quét",
  [AuditEventType.Reconciled]: "Đối chiếu kết quả",
  [AuditEventType.DiscrepancyResolved]: "Xác nhận nguyên nhân",
  [AuditEventType.AdjustmentReviewed]: "Xét duyệt điều chỉnh",
  [AuditEventType.AdjustmentApplied]: "Áp dụng điều chỉnh",
  [AuditEventType.Counted]: "Xác nhận kiểm đếm",
  [AuditEventType.Closed]: "Chốt giao ca",
  [AuditEventType.Cancelled]: "Hủy phiên",
  [AuditEventType.HandoverConfirmed]: "Xác nhận bên giao/nhận",
};
