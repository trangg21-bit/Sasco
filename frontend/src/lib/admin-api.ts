import type { RfidStatus } from "@/types/rfid.types";

export const Permission = {
  UsersRead: "users.read",
  UsersWrite: "users.write",
  GroupsRead: "groups.read",
  GroupsWrite: "groups.write",
  ShiftsRead: "shifts.read",
  ShiftsWrite: "shifts.write",
  WarehousesRead: "warehouses.read",
  WarehousesWrite: "warehouses.write",
  RfidRead: "rfid.read",
  RfidWrite: "rfid.write",
  LabelsRead: "labels.read",
  LabelsWrite: "labels.write",
  ReceiptsRead: "receipts.read",
  ReceiptsWrite: "receipts.write",
  ReceiptsReverse: "receipts.reverse",
  InventoryRead: "inventory.read",
  ProductsRead: "products.read",
  ProductsWrite: "products.write",
  SkusRead: "skus.read",
  SkusWrite: "skus.write",
  CategoriesRead: "categories.read",
  CategoriesWrite: "categories.write",
  AuditsRead: "audits.read",
  AuditsWrite: "audits.write",
  AuditsClose: "audits.close",
  AuditsApprove: "audits.approve",
  AuditsIntegrate: "audits.integrate",
  PosSell: "pos.sell",
} as const;
export const AdminResource = {
  Users: "users",
  Groups: "groups",
  Shifts: "shifts",
  Warehouses: "warehouses",
} as const;
export type AdminResource = (typeof AdminResource)[keyof typeof AdminResource];
export const AdminSubResource = {
  Areas: "areas",
} as const;
export const WarehouseType = { Warehouse: "warehouse", Store: "store" } as const;
export const ApiRoute = {
  AuthStatus: "/auth/status",
  Login: "/auth/login",
  Logout: "/auth/logout",
  Setup: "/auth/setup",
  AdminData: "/admin/data",
  AdminReset: "/admin/reset",
  Admin: "/admin",
  Active: "active",
  RfidGateVerify: "/rfid-gate/verify",
  RfidGateAlerts: "/rfid-gate/alerts",
  RfidGateEvidence: "/rfid-gate/evidence",
  Cameras: "/cameras",
  CamerasByGate: "/cameras/by-gate",
  CameraPlayback: "/cameras/playback",
  Devices: "/devices",
} as const;
export const QueryKey = { Auth: "auth-status", Admin: "admin-data" } as const;
export const AppEvent = { SessionExpired: "sasco:session-expired" } as const;
export const HttpMethod = { Post: "POST", Put: "PUT", Patch: "PATCH", Delete: "DELETE" } as const;
export const FilterValue = {
  All: "all",
  Active: "active",
  Locked: "locked",
  None: "none",
} as const;
export const AdminStatus = {
  Active: "Hoạt động",
  Locked: "Đã khóa",
  Suspended: "Tạm ngưng",
  SystemGroup: "Nhóm hệ thống",
  CustomGroup: "Nhóm tùy chỉnh",
} as const;
export const AppRoute = {
  Overview: "/",
  Products: "/products",
  Skus: "/skus",
  ProductTypes: "/categories/product-types",
  ProductGroups: "/categories/product-groups",
  Units: "/categories/units",
  Inventory: "/inventory",
  InventoryMovements: "/inventory-movements",
  Receipts: "/receipts",
  Issues: "/issues",
  Transfers: "/transfers",
  InventoryAudit: "/inventory-audit",
  InventoryAuditSessions: "/inventory-audit/sessions",
  InventoryAuditWorkspace: "/inventory-audit/workspace",
  InventoryAuditOpening: "/inventory-audit/opening",
  InventoryAuditSales: "/inventory-audit/sales",
  InventoryAuditExpected: "/inventory-audit/expected",
  InventoryAuditScan: "/inventory-audit/scan",
  InventoryAuditDifferences: "/inventory-audit/differences",
  InventoryAuditHandover: "/inventory-audit/handover",
  Suppliers: "/suppliers",
  Reports: "/reports",
  Users: "/users",
  Groups: "/user-groups",
  Shifts: "/shifts",
  Warehouses: "/warehouses",
  Rfid: "/rfid",
  RfidGate: "/rfid-gate",
  Cameras: "/cameras",
  LabelTemplates: "/label-templates",
  Pos: "/pos",
  PosCustomer: "/pos-customer",
  PosOrders: "/pos-orders",
  PosPayments: "/pos-payments",
} as const;
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  shiftId: string | null;
  groupIds: string[];
  warehouseIds: string[];
  lastLogin: string | null;
}
export interface SessionUser extends AdminUser {
  permissions: string[];
  preferredWarehouseId: string | null;
}
export interface AdminGroup {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  userIds: string[];
  system: boolean;
}
export interface AdminShift {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  description: string;
}
export interface AdminWarehouse {
  id: string;
  code: string;
  name: string;
  type: (typeof WarehouseType)[keyof typeof WarehouseType];
  address: string;
  airport?: string;
  terminal?: string;
  customsCode?: string;
  capacity?: string;
  operatingHours?: string;
  managerId?: string | null;
  phone?: string;
  email?: string;
  description?: string;
  active: boolean;
  userIds: string[];
}
export interface AdminArea {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
}
export interface AdminData {
  users: AdminUser[];
  groups: AdminGroup[];
  shifts: AdminShift[];
  warehouses: AdminWarehouse[];
  areas?: AdminArea[];
  permissionCatalog: { key: string; label: string }[];
}
export interface AuthStatus {
  needsSetup: boolean;
  user: SessionUser | null;
}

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
  gateName?: string | null;
  isActive: boolean;
  sortOrder: number;
  metadata?: Record<string, unknown>;
}

export interface GateCameraMapping {
  id: string;
  warehouseId: string;
  gateName: string;
  cameraId: string;
  isDefault: boolean;
  camera?: CameraView;
}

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

export interface CreateDeviceRequest {
  code: string;
  name: string;
  type: string;
  connectionType: string;
  warehouseId?: string | null;
  locationName?: string;
  config?: Record<string, unknown>;
  description?: string;
  isActive?: boolean;
}

export interface UpdateDeviceRequest {
  code?: string;
  name?: string;
  type?: string;
  connectionType?: string;
  warehouseId?: string | null;
  locationName?: string;
  config?: Record<string, unknown>;
  description?: string;
  isActive?: boolean;
}

export interface CameraLiveStreamResult {
  cameraId: string;
  code: string;
  name: string;
  locationType: string;
  locationName: string;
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
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
/** Địa chỉ đầy đủ của một route API (dùng cho tải / tải lên file, nơi không thể dùng `api()`). */
export const apiUrl = (route: string) =>
  `${import.meta.env["VITE_API_URL"] ?? "/api"}${route}`;
export async function api<T>(route: string, method?: string, data?: unknown): Promise<T> {
  const response = await fetch(apiUrl(route), {
    credentials: "include",
    ...(method ? { method } : {}),
    ...(data === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  });
  let body: Record<string, unknown> = {};
  if (typeof response.text === "function") {
    const text = await response.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = { message: text };
      }
    }
  } else if (typeof (response as { json?: () => Promise<unknown> }).json === "function") {
    try {
      body = (await (response as { json: () => Promise<Record<string, unknown>> }).json()) ?? {};
    } catch {
      body = {};
    }
  }
  if (!response.ok) {
    if (response.status === 401 && route !== ApiRoute.Login)
      window.dispatchEvent(new Event(AppEvent.SessionExpired));
    const bodyMsg = typeof body["message"] === "string" ? body["message"].trim() : "";
    const msg = bodyMsg || response.statusText || `Lỗi máy chủ (${response.status})`;
    throw new ApiError(msg, response.status);
  }
  return body as T;
}
export const resourcePath = (
  resource: AdminResource | (typeof AdminSubResource)[keyof typeof AdminSubResource] | string,
  id?: string,
) => `${ApiRoute.Admin}/${resource}${id ? `/${id}` : ""}`;
export const getErrorMessage = (error: unknown) => {
  if (error instanceof Error && error.message && error.message.trim()) {
    return error.message.trim();
  }
  return "Không thể kết nối máy chủ backend.";
};

export const PosOrderStatus = { Draft: "draft", PendingPayment: "pending_payment", Paid: "paid", Cancelled: "cancelled" } as const;
export type PosOrderStatus = typeof PosOrderStatus[keyof typeof PosOrderStatus];

export const PosPaymentMethod = { Qr: "qr", Card: "card" } as const;
export const PosPaymentStatus = { Pending: "pending", Success: "success", Failed: "failed", Cancelled: "cancelled" } as const;
export const PosPassengerType = { Departure: "departure", Transit: "transit", Arrival: "arrival" } as const;
export const PosPurchaseConditionRule = { DepartureTransitUnlimited: "departure_transit_unlimited" } as const;
export const PosScanStatus = { Accepted: "accepted", Rejected: "rejected" } as const;
export const PosRoute = { RemoveItem: "/pos/orders/:id/items/:tagId" } as const;

export interface ScannedEpcResult {
  epc: string;
  status: typeof PosScanStatus[keyof typeof PosScanStatus];
  reason?: string;
  skuId?: string;
  skuCode?: string;
  skuName?: string;
  unit?: string | null;
  unitPrice?: number;
  productImage?: string | null | undefined;
  tagId?: string;
  tagStatus?: RfidStatus;
  warehouseId?: string | null;
}

export interface SalesOrderLineView {
  id: string;
  orderId: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  unit: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  productImage?: string | null | undefined;
  epcs: string[];
  rfidTags: { epc: string; status: RfidStatus; tagId: string }[];
}

export interface PaymentAttemptView {
  id: string;
  orderId: string;
  method: string;
  amount: number;
  status: string;
  referenceCode: string | null;
  failureReason: string | null;
  attemptedAt: string;
  provider?: string | null;
  providerStatus?: number | null;
  providerOrderCode?: string | null;
  providerTransactionId?: string | null;
  qrCode?: string | null;
  paymentUrl?: string | null;
  qrExpiresAt?: string | null;
  bankCode?: string | null;
  bankName?: string | null;
  paymentChannel?: string | null;
  accountMasked?: string | null;
  providerPaidAt?: string | null;
  providerMeta?: Record<string, unknown> | null;
}

export interface SalesOrderView {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  cashierId: string;
  cashierName: string;
  status: PosOrderStatus;
  currency: string;
  totalAmount: number;
  paidAt: string | null;
  passengerName: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  nationality: string | null;
  dateOfBirth: string | null;
  passengerType: string | null;
  flightNumber: string | null;
  flightDestination: string | null;
  purchaseCondition: {
    rule: typeof PosPurchaseConditionRule[keyof typeof PosPurchaseConditionRule];
    unlimitedQuantity: boolean;
    unlimitedValue: boolean;
    blocked: boolean;
    destination: string | null;
  } | null;
  sourceEventId: string | null;
  createdAt: string;
  updatedAt: string;
  lines: SalesOrderLineView[];
  payments: PaymentAttemptView[];
  isSimulated?: boolean;
}
