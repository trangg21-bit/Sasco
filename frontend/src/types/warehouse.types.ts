/** Kho đang hoạt động mà người dùng được gán (cho ô chọn kho và màn hình chọn điểm làm việc). */
export interface AssignedWarehouse {
  id: string;
  code: string;
  name: string;
  type?: "warehouse" | "store";
  address?: string;
  airport?: string;
  terminal?: string;
  operatingHours?: string;
  phone?: string;
  email?: string;
  description?: string;
}
