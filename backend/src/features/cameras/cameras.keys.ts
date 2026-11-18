export const CameraLocationType = {
  Cashier: "cashier",
  Transaction: "transaction",
  Shelf: "shelf",
  Gate: "gate",
  Other: "other",
} as const;
export type CameraLocationType = (typeof CameraLocationType)[keyof typeof CameraLocationType];

export const CameraStreamType = {
  WebRTC: "webrtc",
  HLS: "hls",
  Sample: "sample",
  Unconfigured: "unconfigured",
} as const;
export type CameraStreamType = (typeof CameraStreamType)[keyof typeof CameraStreamType];

export const CAMERA_LOCATION_LABELS: Record<CameraLocationType, string> = {
  [CameraLocationType.Cashier]: "Giám sát thu ngân (POS)",
  [CameraLocationType.Transaction]: "Giám sát giao dịch (ghi âm)",
  [CameraLocationType.Shelf]: "Giám sát khu vực trưng bày / kệ hàng",
  [CameraLocationType.Gate]: "Giám sát cổng vào & lối ra",
  [CameraLocationType.Other]: "Khu vực khác",
};

export const DEFAULT_PLAYBACK_PRE_SECONDS = 10;
export const DEFAULT_PLAYBACK_POST_SECONDS = 20;
