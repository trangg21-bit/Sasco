import { Tone } from "@/components/app/StatusBadge";
import {
  RfidGateAlertLevel,
  RfidGateResolutionAction,
  RfidGateResolutionStatus,
  RfidGateStatus,
} from "@/lib/admin-api";

export interface GateReadItem {
  epc: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  readCount: number;
  status: RfidGateStatus;
  statusLabel: string;
  tone: Tone;
  skuCode?: string;
  skuName?: string;
  productName?: string;
  unit?: string;
  alertId?: string;
  rawFrame?: string;
  message: string;
  snapshotUrl?: string;
  cameraName?: string;
  cameraId?: string;
}

export interface GateSnapshotItem {
  epc: string;
  snapshotUrl?: string | null;
  cameraName?: string | null;
  gateName?: string | null;
  warehouseName?: string | null;
  time?: string | Date | null;
  status?: string | null;
  statusLabel?: string | null;
  skuCode?: string | null;
  skuName?: string | null;
  productName?: string | null;
}

export const GATE_STATUS_LABEL: Record<RfidGateStatus, string> = {
  [RfidGateStatus.Paid]: "Đã thanh toán",
  [RfidGateStatus.Unpaid]: "Chưa thanh toán",
  [RfidGateStatus.OtherStore]: "Kho khác",
  [RfidGateStatus.Unknown]: "Tem ngoài hệ thống",
  [RfidGateStatus.Unverified]: "Chưa xác minh",
};

export const GATE_STATUS_TONE: Record<RfidGateStatus, Tone> = {
  [RfidGateStatus.Paid]: "success",
  [RfidGateStatus.Unpaid]: "danger",
  [RfidGateStatus.OtherStore]: "info",
  [RfidGateStatus.Unknown]: "neutral",
  [RfidGateStatus.Unverified]: "warning",
};

export const RESOLUTION_STATUS_LABEL: Record<RfidGateResolutionStatus, string> = {
  [RfidGateResolutionStatus.Open]: "Chờ xử lý",
  [RfidGateResolutionStatus.Acknowledged]: "Đã tiếp nhận",
  [RfidGateResolutionStatus.Resolved]: "Đã xử lý",
};

export const RESOLUTION_STATUS_TONE: Record<RfidGateResolutionStatus, Tone> = {
  [RfidGateResolutionStatus.Open]: "danger",
  [RfidGateResolutionStatus.Acknowledged]: "warning",
  [RfidGateResolutionStatus.Resolved]: "success",
};

export const RESOLUTION_ACTION_LABEL: Record<RfidGateResolutionAction, string> = {
  [RfidGateResolutionAction.Recovered]: "Thu hồi hàng tại chỗ",
  [RfidGateResolutionAction.PaidAfter]: "Khách quay lại quầy thanh toán",
  [RfidGateResolutionAction.FaultyTag]: "Tem lỗi kỹ thuật",
  [RfidGateResolutionAction.NearShelf]: "Kệ sát cổng quét dính",
  [RfidGateResolutionAction.SuspectedLoss]: "Nghi vấn thất thoát",
};
