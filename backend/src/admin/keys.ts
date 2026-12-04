export const Permission = {
  UsersRead: "users.read", UsersWrite: "users.write",
  GroupsRead: "groups.read", GroupsWrite: "groups.write",
  ShiftsRead: "shifts.read", ShiftsWrite: "shifts.write",
  WarehousesRead: "warehouses.read", WarehousesWrite: "warehouses.write",
  RfidRead: "rfid.read", RfidWrite: "rfid.write",
  LabelsRead: "labels.read", LabelsWrite: "labels.write",
  ReceiptsRead: "receipts.read", ReceiptsWrite: "receipts.write", ReceiptsReverse: "receipts.reverse",
  InventoryRead: "inventory.read",
  SkusRead: "skus.read", SkusWrite: "skus.write",
  CategoriesRead: "categories.read", CategoriesWrite: "categories.write",
  ProductsRead: "products.read", ProductsWrite: "products.write",
  AuditsRead: "audits.read", AuditsWrite: "audits.write", AuditsClose: "audits.close",
  AuditsApprove: "audits.approve", AuditsIntegrate: "audits.integrate",
  PosSell: "pos.sell",
} as const;
export const WarehouseType = { Warehouse: "warehouse", Store: "store" } as const;
export const AdminResource = { Users: "users", Groups: "groups", Shifts: "shifts", Warehouses: "warehouses", Areas: "areas" } as const;
export const AuthRoute = { Root: "auth", Status: "status", Setup: "setup", Login: "login", MobileLogin: "mobile-login", Logout: "logout", Profile: "profile", ProfileWarehouses: "profile/warehouses", PreferredWarehouse: "profile/preferred-warehouse", Avatar: "profile/avatar", Password: "password" } as const;
export const AdminRoute = { Root: "admin", Data: "data", Reset: "reset", Id: ":id" } as const;
export const UserAction = { Active: "active" } as const;
export const SecurityKey = { Permission: "permission", SessionCookie: "sasco_session" } as const;
export const PostgresError = { Unique: "23505", ForeignKey: "23503", Restrict: "23001", InvalidValue: "22P02", Check: "23514" } as const;
export const PosOrderStatus = { Draft: "draft", PendingPayment: "pending_payment", Paid: "paid", Cancelled: "cancelled" } as const;
export const PosPaymentMethod = { Qr: "qr", Card: "card" } as const;
export const PosCardEntryMode = { Tap: "tap", Chip: "chip", Swipe: "swipe" } as const;
export const PosCardMetadataKey = { CardRead: "cardRead", Simulated: "isSimulated" } as const;
export const PosPaymentStatus = { Pending: "pending", Success: "success", Failed: "failed", Cancelled: "cancelled" } as const;
export const PosPassengerType = { Departure: "departure", Transit: "transit", Arrival: "arrival" } as const;
export const PosPurchaseConditionRule = { DepartureTransitUnlimited: "departure_transit_unlimited" } as const;
export const PosScanStatus = { Accepted: "accepted", Rejected: "rejected" } as const;
export const PosRoute = {
  Root: "pos", Orders: "orders", CreateOrder: "orders", StartPayment: "orders/:id/payments", SimulatePayment: "orders/:id/payments/:attemptId/simulate",
  CancelOrder: "orders/:id/cancel", ScanEpc: "orders/:id/scan-epcs", Receipt: "orders/:id/receipt",
  RemoveItem: "orders/:id/items/:tagId",
} as const;
export const PosSourceSystem = "POS_POC" as const;
