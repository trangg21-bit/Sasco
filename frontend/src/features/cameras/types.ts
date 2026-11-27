export const CameraLocationType = {
  Cashier: "cashier",
  Transaction: "transaction",
  Shelf: "shelf",
  Gate: "gate",
  Other: "other",
} as const;
export type CameraLocationType = (typeof CameraLocationType)[keyof typeof CameraLocationType];

export const CAMERA_LOCATION_LABEL: Record<string, string> = {
  cashier: "Giám sát thu ngân (POS)",
  transaction: "Giám sát giao dịch (ghi âm)",
  shelf: "Giám sát khu vực trưng bày / kệ hàng",
  gate: "Giám sát cổng vào & lối ra",
  other: "Khu vực khác",
};

export const CameraStreamType = {
  WebRTC: "webrtc",
  HLS: "hls",
  Sample: "sample",
  Unconfigured: "unconfigured",
} as const;
export type CameraStreamType = (typeof CameraStreamType)[keyof typeof CameraStreamType];
