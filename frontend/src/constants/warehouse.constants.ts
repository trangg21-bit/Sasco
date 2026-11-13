/** API trả về danh sách kho được gán; mỗi tính năng có route riêng để kiểm tra đúng quyền của tính năng đó. */
export enum WarehouseRoute {
  Rfid = "/rfid/warehouses",
  Receipts = "/receipts/warehouses",
  Inventory = "/inventory/warehouses",
}

export enum WarehouseQueryKey {
  Assigned = "assigned-warehouses",
}
