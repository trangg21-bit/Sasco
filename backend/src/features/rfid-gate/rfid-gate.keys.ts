export const RfidGateStatus = {
  Unpaid: "unpaid",
  Paid: "paid",
  OtherStore: "other_store",
  Unknown: "unknown",
  Unverified: "unverified",
} as const;
export type RfidGateStatus = (typeof RfidGateStatus)[keyof typeof RfidGateStatus];

export const RfidGateAlertLevel = {
  Warning: "warning",
  Info: "info",
  Normal: "normal",
} as const;
export type RfidGateAlertLevel = (typeof RfidGateAlertLevel)[keyof typeof RfidGateAlertLevel];

export const RfidGateResolutionStatus = {
  Open: "open",
  Acknowledged: "acknowledged",
  Resolved: "resolved",
} as const;
export type RfidGateResolutionStatus = (typeof RfidGateResolutionStatus)[keyof typeof RfidGateResolutionStatus];

export const RfidGateResolutionAction = {
  Recovered: "recovered",
  PaidAfter: "paid_after",
  FaultyTag: "faulty_tag",
  NearShelf: "near_shelf",
  SuspectedLoss: "suspected_loss",
} as const;
export type RfidGateResolutionAction = (typeof RfidGateResolutionAction)[keyof typeof RfidGateResolutionAction];

export const RFID_GATE_DEBOUNCE_SECONDS = 30;
