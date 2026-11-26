import { z } from "zod";
import { Permission, WarehouseType } from "./keys";

export const permissionCatalog = [
  { key: Permission.UsersRead, label: "Xem người dùng" },
  { key: Permission.UsersWrite, label: "Quản lý người dùng, khóa tài khoản, phân ca" },
  { key: Permission.GroupsRead, label: "Xem nhóm người dùng" },
  { key: Permission.GroupsWrite, label: "Quản lý nhóm, thành viên và phân quyền" },
  { key: Permission.ShiftsRead, label: "Xem ca làm việc" },
  { key: Permission.ShiftsWrite, label: "Thêm, sửa, xóa ca làm việc" },
  { key: Permission.WarehousesRead, label: "Xem kho/cửa hàng" },
  { key: Permission.WarehousesWrite, label: "Quản lý kho/cửa hàng, khu vực và thành viên" },
  { key: Permission.RfidRead, label: "Xem, tra cứu RFID" },
  { key: Permission.RfidWrite, label: "Tạo RFID, đổi trạng thái, gán mẫu tem" },
  { key: Permission.LabelsRead, label: "Xem mẫu tem" },
  { key: Permission.LabelsWrite, label: "Quản lý mẫu tem" },
  { key: Permission.ReceiptsRead, label: "Xem, xuất danh sách phiếu nhập" },
  { key: Permission.ReceiptsWrite, label: "Tạo, sửa, hoàn tất, hủy phiếu nhập" },
  { key: Permission.ReceiptsReverse, label: "Hủy phiếu nhập đã hoàn tất (đảo tồn kho và RFID)" },
  { key: Permission.InventoryRead, label: "Xem tồn kho và lịch sử biến động" },
  { key: Permission.SkusRead, label: "Xem sản phẩm và SKU" },
  { key: Permission.SkusWrite, label: "Tạo sản phẩm, tự động sinh và quản lý SKU" },
  { key: Permission.CategoriesRead, label: "Xem danh mục (loại, nhóm hàng hóa, đơn vị tính)" },
  { key: Permission.CategoriesWrite, label: "Quản lý danh mục (loại, nhóm hàng hóa, đơn vị tính)" },
  { key: Permission.ProductsRead, label: "Xem, xuất danh sách sản phẩm" },
  { key: Permission.ProductsWrite, label: "Thêm, import, sửa, đổi trạng thái sản phẩm" },
  { key: Permission.AuditsRead, label: "Xem phiên kiểm kê và xuất danh sách" },
  { key: Permission.AuditsWrite, label: "Tạo phiên, quét và xử lý chênh lệch kiểm kê" },
  { key: Permission.AuditsClose, label: "Xác nhận và chốt giao ca" },
  { key: Permission.AuditsApprove, label: "Duyệt và áp dụng điều chỉnh kiểm kê" },
  { key: Permission.AuditsIntegrate, label: "Đồng bộ biến động tồn từ POS/RFID" },
] as const;
export const permissionKeys = permissionCatalog.map(p => p.key);
const name = z.string().trim().min(1, "Tên không được để trống").max(150);
const ids = z.array(z.string().uuid()).max(500).refine(v => new Set(v).size === v.length, "Không chọn trùng mục");
const email = z.string().trim().toLowerCase().email("Email không hợp lệ").max(254);
export const password = z.string().min(10, "Mật khẩu cần ít nhất 10 ký tự").max(128);
/** Ảnh đại diện dạng data URL đã thu nhỏ ở trình duyệt; null = xóa ảnh. Giới hạn nằm dưới mức body JSON mặc định (100 KB). */
export const avatarSchema = z.object({
  avatar: z.string().regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Ảnh không hợp lệ").max(90_000, "Ảnh quá lớn").nullable(),
}).strict();
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Nhập mật khẩu hiện tại").max(128),
  // Tự đổi mật khẩu không ép độ dài tối thiểu (khác với tạo / đặt lại mật khẩu bởi quản trị)
  newPassword: z.string().min(1, "Nhập mật khẩu mới").max(128),
}).strict();
export const identitySchema = z.object({ name, email, password }).strict();
export const updateProfileSchema = z.object({ name }).strict();
export const preferredWarehouseSchema = z.object({ warehouseId: z.string().uuid() }).strict();
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
}).strict();
export const userSchema = z.object({
  name, email, password: password.optional(), active: z.boolean(),
  groupIds: ids, warehouseIds: ids, shiftId: z.string().uuid().nullable(),
}).strict();
export const groupSchema = z.object({
  name, description: z.string().trim().max(500),
  permissions: z.array(z.string()).refine(v => v.every(p => permissionKeys.includes(p as typeof permissionKeys[number])), "Quyền không hợp lệ"),
  userIds: ids,
}).strict();
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,29}$/, "Mã chỉ gồm A–Z, 0–9, gạch ngang hoặc gạch dưới");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ không hợp lệ");
export const shiftSchema = z.object({ code, name, startTime: time, endTime: time, description: z.string().trim().max(500) })
  .strict().refine(v => v.startTime !== v.endTime, "Giờ bắt đầu và kết thúc phải khác nhau");
export const warehouseSchema = z.object({
  code,
  name,
  type: z.enum([WarehouseType.Warehouse, WarehouseType.Store]),
  address: z.string().trim().max(500),
  airport: z.string().trim().max(150).optional().default(""),
  terminal: z.string().trim().max(150).optional().default(""),
  customsCode: z.string().trim().max(50).optional().default(""),
  capacity: z.string().trim().max(100).optional().default(""),
  operatingHours: z.string().trim().max(100).optional().default(""),
  managerId: z.string().uuid().nullable().optional().default(null),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().max(255).optional().default(""),
  description: z.string().trim().max(1000).optional().default(""),
  active: z.boolean(),
  userIds: ids,
}).strict();
export const areaSchema = z.object({
  warehouseId: z.string().uuid(),
  code,
  name,
}).strict();
export const updateAreaSchema = z.object({
  code,
  name,
}).strict();
export type UserInput = z.infer<typeof userSchema>;
export type GroupInput = z.infer<typeof groupSchema>;
export type ShiftInput = z.infer<typeof shiftSchema>;
export type WarehouseInput = z.infer<typeof warehouseSchema>;
export type AreaInput = z.infer<typeof areaSchema>;
export type UpdateAreaInput = z.infer<typeof updateAreaSchema>;
export interface AdminArea {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
}
export interface PublicUser {
  id: string; name: string; email: string; active: boolean; shiftId: string | null;
  groupIds: string[]; warehouseIds: string[]; lastLogin: string | null;
}
export interface SessionUser extends PublicUser { permissions: string[]; preferredWarehouseId: string | null }
/** Thông tin cá nhân của người đang đăng nhập, đã tra tên ca / nhóm / kho. */
export interface UserProfile {
  name: string; email: string; active: boolean; lastLogin: string | null; createdAt: string; avatar: string | null;
  shift: { code: string; name: string; startTime: string; endTime: string } | null;
  groups: { name: string; description: string }[];
  warehouses: { code: string; name: string; type: "warehouse" | "store" }[];
}
