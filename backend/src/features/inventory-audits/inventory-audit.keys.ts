/** Business keys shared by the database contract and future inventory audit APIs. */
export const InventoryAuditStatus = {
  Scheduled: "scheduled", Working: "working",
  Draft: "draft", Counting: "counting", Reconciling: "reconciling",
  Counted: "counted", Closed: "closed", Cancelled: "cancelled",
} as const;
export const InventoryAuditOpeningSource = {
  PreviousHandover: "previous_handover", InitialSnapshot: "initial_snapshot",
} as const;
export const InventoryAuditHandoverBasis = { System: "system", AdjustedActual: "adjusted_actual" } as const;
export const InventoryAuditSnapshotKind = { Opening: "opening", Expected: "expected", Handover: "handover" } as const;
export const InventoryAuditRealtime = { Path: "/api/inventory-audits/realtime", Channel: "sasco_audit_handover", Changed: "changed" } as const;
export const InventoryAuditMovementBucket = {
  Receipt: "receipt", Return: "return", Sale: "sale", Issue: "issue", Adjustment: "adjustment",
} as const;
export const InventoryAuditScanStatus = {
  Scanning: "scanning", Paused: "paused", Completed: "completed", Discarded: "discarded",
} as const;
export const InventoryAuditReadClassification = {
  Valid: "valid", Sold: "sold", Unknown: "unknown", WrongLocation: "wrong_location", InvalidStatus: "invalid_status",
} as const;
export const InventoryAuditDiscrepancyKind = {
  Missing: "missing", Unexpected: "unexpected", WrongLocation: "wrong_location", Unknown: "unknown", InvalidStatus: "invalid_status",
} as const;
export const InventoryAuditDiscrepancyStatus = { Open: "open", Recount: "recount", Resolved: "resolved", Accepted: "accepted" } as const;
export const InventoryAuditReason = {
  MissedRead: "missed_read", UnpaidExit: "unpaid_exit", WrongLocation: "wrong_location",
  LateTransaction: "late_transaction", DamagedTag: "damaged_tag", UnknownTag: "unknown_tag", Other: "other",
} as const;
export const InventoryAuditAdjustmentStatus = { Pending: "pending", Approved: "approved", Rejected: "rejected", Applied: "applied" } as const;
export const InventoryAuditEvidenceType = { GateAlert: "gate_alert", Sale: "sale", Receipt: "receipt", Note: "note" } as const;
export const InventoryAuditEventType = {
  ShiftStarted: "shift_started",
  Created: "created", SnapshotTaken: "snapshot_taken", ScanStarted: "scan_started", ScanCompleted: "scan_completed",
  Reconciled: "reconciled", DiscrepancyResolved: "discrepancy_resolved", AdjustmentReviewed: "adjustment_reviewed",
  AdjustmentApplied: "adjustment_applied", Counted: "counted", Closed: "closed", Cancelled: "cancelled", HandoverConfirmed: "handover_confirmed",
} as const;
export const InventoryAuditReferenceType = { Audit: "inventory_audit" } as const;
export const InventoryAuditRoute = {
  StartShift: ":id/start-shift", Snapshot: ":id/snapshot",
  Root: "inventory-audits", Options: "options", SourceEvents: "source-events", Areas: "areas", Locations: "locations",
  Id: ":id", StartScan: ":id/scan-runs", Reads: ":id/reads", Complete: ":id/complete-scan",
  Resolve: ":id/resolve", Evidence: ":id/evidence", Adjust: ":id/adjustments", Review: ":id/review-adjustment",
  Count: ":id/count", Confirm: ":id/confirm", Close: ":id/close", Cancel: ":id/cancel",
} as const;
export const InventoryLedgerType = { Receipt: "receipt", Issue: "issue", Adjust: "adjust" } as const;
export const InventoryAuditDecision = { Approve: "approve", Reject: "reject" } as const;
export const InventoryAuditConfirmation = { Giver: "giver", Receiver: "receiver" } as const;
