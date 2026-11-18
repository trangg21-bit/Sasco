import { z } from "zod";

export const cameraListQuerySchema = z.object({
  warehouseId: z.string().uuid().optional(),
  locationType: z.string().optional(),
});
export type CameraListQuery = z.infer<typeof cameraListQuerySchema>;

export const gateCameraQuerySchema = z.object({
  warehouseId: z.string().uuid(),
  gateName: z.string().min(1),
});
export type GateCameraQuery = z.infer<typeof gateCameraQuerySchema>;

export const createCameraSchema = z.object({
  warehouseId: z.string().uuid(),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(100),
  locationType: z.enum(["cashier", "transaction", "shelf", "gate", "other"]),
  locationName: z.string().max(100).default(""),
  ipAddress: z.string().max(100).optional().nullable(),
  port: z.number().int().min(1).max(65535).optional().nullable(),
  username: z.string().max(100).optional().nullable(),
  password: z.string().max(255).optional().nullable(),
  rtspPath: z.string().max(255).optional().nullable(),
  streamType: z.enum(["webrtc", "hls", "sample", "unconfigured"]).optional().default("unconfigured"),
  streamUrl: z.string().max(500).optional().default(""),
  playbackSupport: z.boolean().optional().default(false),
  gateName: z.string().max(100).optional().nullable(),
});
export type CreateCameraInput = z.infer<typeof createCameraSchema>;

export const updateCameraConfigSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  locationType: z.enum(["cashier", "transaction", "shelf", "gate", "other"]).optional(),
  locationName: z.string().max(100).optional(),
  ipAddress: z.string().max(100).optional().nullable(),
  port: z.number().int().min(1).max(65535).optional().nullable(),
  username: z.string().max(100).optional().nullable(),
  password: z.string().max(255).optional().nullable(),
  rtspPath: z.string().max(255).optional().nullable(),
  streamType: z.enum(["webrtc", "hls", "sample", "unconfigured"]).optional(),
  streamUrl: z.string().max(500).optional(),
  playbackSupport: z.boolean().optional(),
  gateName: z.string().max(100).optional().nullable(),
  isActive: z.boolean().optional(),
});
export type UpdateCameraConfigInput = z.infer<typeof updateCameraConfigSchema>;

export const updateCameraStreamSchema = updateCameraConfigSchema;
export type UpdateCameraStreamInput = UpdateCameraConfigInput;
