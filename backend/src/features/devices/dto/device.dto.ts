import { z } from "zod";

export const DeviceType = {
  RfidDesktop: "rfid_desktop",
  RfidGate: "rfid_gate",
  PassportReader: "passport_reader",
  BarcodeScanner: "barcode_scanner",
  ThermalPrinter: "thermal_printer",
  ElectronicScale: "electronic_scale",
  PosEdc: "pos_edc",
  NetworkCamera: "network_camera",
  Other: "other",
} as const;

export const DeviceConnectionType = {
  Serial: "serial",
  UsbHid: "usb_hid",
  LocalAgent: "local_agent",
  NetworkIp: "network_ip",
  Bluetooth: "bluetooth",
} as const;

export const createDeviceSchema = z.object({
  code: z.string().trim().min(1, "Mã thiết bị không được để trống").max(50),
  name: z.string().trim().min(1, "Tên thiết bị không được để trống").max(150),
  type: z.enum([
    DeviceType.RfidDesktop,
    DeviceType.RfidGate,
    DeviceType.PassportReader,
    DeviceType.BarcodeScanner,
    DeviceType.ThermalPrinter,
    DeviceType.ElectronicScale,
    DeviceType.PosEdc,
    DeviceType.NetworkCamera,
    DeviceType.Other,
  ]),
  connectionType: z.enum([
    DeviceConnectionType.Serial,
    DeviceConnectionType.UsbHid,
    DeviceConnectionType.LocalAgent,
    DeviceConnectionType.NetworkIp,
    DeviceConnectionType.Bluetooth,
  ]),
  warehouseId: z.string().uuid("Mã kho không hợp lệ").optional().nullable(),
  locationName: z.string().trim().max(150).optional().default(""),
  config: z.record(z.unknown()).optional().default({}),
  description: z.string().trim().max(500).optional().default(""),
  isActive: z.boolean().optional().default(true),
});

export const updateDeviceSchema = createDeviceSchema.partial();

export const deviceListQuerySchema = z.object({
  warehouseId: z.string().optional(),
  type: z.string().optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
});

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;
export type DeviceListQuery = z.infer<typeof deviceListQuerySchema>;

export interface DeviceView {
  id: string;
  code: string;
  name: string;
  type: string;
  connectionType: string;
  warehouseId: string | null;
  warehouseName?: string | null;
  locationName: string;
  config: Record<string, unknown>;
  isActive: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}
