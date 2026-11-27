import { RfidGateAlertLevel, RfidGateResolutionAction, RfidGateResolutionStatus, RfidGateStatus } from "../rfid-gate.keys";

export interface RfidGateAlertView {
  id: string;
  warehouseId: string;
  warehouseName: string;
  gateName: string;
  epc: string;
  tagId: string | null;
  skuId: string | null;
  skuCode: string | null;
  skuName: string | null;
  productName: string | null;
  unit: string | null;
  status: RfidGateStatus;
  alertLevel: RfidGateAlertLevel;
  readCount: number;
  firstReadAt: string;
  lastReadAt: string;
  resolutionStatus: RfidGateResolutionStatus;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolvedByName: string | null;
  resolutionAction: RfidGateResolutionAction | null;
  resolutionNote: string;
  rawFrame: string | null;
  cameraId?: string | null;
  cameraName?: string | null;
  cameraCode?: string | null;
  playbackRef?: string | null;
  snapshotUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerifyGateEpcResult {
  epc: string;
  status: RfidGateStatus;
  alertLevel: RfidGateAlertLevel;
  shouldAlarm: boolean;
  message: string;
  tag: {
    id: string | null;
    skuId: string | null;
    skuCode: string | null;
    skuName: string | null;
    productName: string | null;
    unit: string | null;
    status: string | null;
    warehouseId: string | null;
    warehouseName: string | null;
  } | null;
  alert: RfidGateAlertView | null;
  snapshotUrl?: string | null;
  cameraName?: string | null;
  cameraId?: string | null;
}
