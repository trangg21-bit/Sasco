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
  Admin: "/admin",
  Active: "active",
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
  LabelTemplates: "/label-templates",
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
  const body = await response.json();
  if (!response.ok) {
    if (response.status === 401 && route !== ApiRoute.Login)
      window.dispatchEvent(new Event(AppEvent.SessionExpired));
    throw new ApiError(body.message, response.status);
  }
  return body as T;
}
export const resourcePath = (
  resource: AdminResource | (typeof AdminSubResource)[keyof typeof AdminSubResource] | string,
  id?: string,
) => `${ApiRoute.Admin}/${resource}${id ? `/${id}` : ""}`;
export const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Không thể kết nối máy chủ.";
