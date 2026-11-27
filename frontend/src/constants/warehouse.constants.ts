/** API trả về danh sách kho được gán; mỗi tính năng có route riêng để kiểm tra đúng quyền của tính năng đó. */
export enum WarehouseRoute {
  Profile = "/auth/profile/warehouses",
  Preferred = "/auth/profile/preferred-warehouse",
  Rfid = "/rfid/warehouses",
  Receipts = "/receipts/warehouses",
  Inventory = "/inventory/warehouses",
}

export const WorkspaceScope = { Unselected: "all" } as const;

export const WorkspaceStorageKey = {
  Selected: "sasco.workspace.selected",
  Session: "sasco.workspace.session",
} as const;

export enum WarehouseQueryKey {
  Assigned = "assigned-warehouses",
}
