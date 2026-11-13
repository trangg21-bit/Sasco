import {
  LayoutDashboard,
  Package,
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  ClipboardCheck,
  Truck,
  FileBarChart,
  UsersRound,
  ShieldCheck,
  Clock3,
  Building2,
  ScanBarcode,
  Tag,
} from "lucide-react";
import { AppRoute, Permission } from "@/lib/admin-api";

export const navItems = [
  { to: AppRoute.Overview, label: "Tổng quan", icon: LayoutDashboard },
  { to: AppRoute.Products, label: "Hàng hóa", icon: Package },
  { to: AppRoute.Inventory, label: "Tồn kho", icon: Boxes },
  { to: AppRoute.Rfid, label: "RFID", icon: ScanBarcode, permissions: [Permission.RfidRead, Permission.RfidWrite] },
  { to: AppRoute.LabelTemplates, label: "Cấu hình tem", icon: Tag, permissions: [Permission.LabelsRead, Permission.LabelsWrite] },
  { to: AppRoute.Receipts, label: "Nhập kho", icon: ArrowDownToLine, group: "Nghiệp vụ" },
  { to: AppRoute.Issues, label: "Xuất kho", icon: ArrowUpFromLine },
  { to: AppRoute.Transfers, label: "Điều chuyển kho", icon: ArrowLeftRight },
  { to: AppRoute.InventoryAudit, label: "Kiểm kê", icon: ClipboardCheck },
  { to: AppRoute.Suppliers, label: "Nhà cung cấp", icon: Truck, group: "Quản lý" },
  { to: AppRoute.Reports, label: "Báo cáo", icon: FileBarChart },
  { to: AppRoute.Users, label: "Người dùng", icon: UsersRound, permissions: [Permission.UsersRead, Permission.UsersWrite] },
  { to: AppRoute.Groups, label: "Nhóm người dùng", icon: ShieldCheck, permissions: [Permission.GroupsRead, Permission.GroupsWrite] },
  { to: AppRoute.Shifts, label: "Ca làm việc", icon: Clock3, permissions: [Permission.ShiftsRead, Permission.ShiftsWrite] },
  { to: AppRoute.Warehouses, label: "Kho/cửa hàng", icon: Building2, permissions: [Permission.WarehousesRead, Permission.WarehousesWrite] },
] as const;

export const pageTitle = (path: string) =>
  path === AppRoute.Overview ? "Tổng quan kho" : (navItems.find((n) => n.to === path)?.label ?? "");
