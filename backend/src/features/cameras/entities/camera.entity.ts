export interface CameraView {
  id: string;
  warehouseId: string;
  warehouseName?: string;
  code: string;
  name: string;
  locationType: string;
  locationName: string;
  ipAddress?: string | null;
  port?: number | null;
  username?: string | null;
  hasPassword?: boolean;
  rtspPath?: string | null;
  streamType: string;
  streamUrl: string;
  playbackSupport: boolean;
  isActive: boolean;
  sortOrder: number;
  metadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface GateCameraMapping {
  id: string;
  warehouseId: string;
  gateName: string;
  cameraId: string;
  isDefault: boolean;
  camera?: CameraView;
}

export interface CameraLiveStreamResult {
  cameraId: string;
  code: string;
  name: string;
  locationType: string;
  locationName: string;
  ipAddress?: string | null;
  port?: number | null;
  username?: string | null;
  hasPassword?: boolean;
  rtspPath?: string | null;
  streamType: string;
  streamUrl: string;
  isConfigured: boolean;
  message: string;
}

export interface CameraPlaybackResult {
  cameraId: string;
  cameraName: string;
  alertId?: string;
  hasPlayback: boolean;
  playbackUrl?: string;
  startAt: string;
  endAt: string;
  message: string;
}
