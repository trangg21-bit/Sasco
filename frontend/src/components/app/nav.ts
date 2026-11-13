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
} from "lucide-react";
import { AppRoute, Permission } from "@/lib/admin-api";

export const navItems = [
  { to: "/", label: "Tổng quan", icon: LayoutDashboard },
  { to: "/hang-hoa", label: "Hàng hóa", icon: Package },
  { to: "/ton-kho", label: "Tồn kho", icon: Boxes },
  { to: "/nhap-kho", label: "Nhập kho", icon: ArrowDownToLine, group: "Nghiệp vụ" },
  { to: "/xuat-kho", label: "Xuất kho", icon: ArrowUpFromLine },
  { to: "/dieu-chuyen", label: "Điều chuyển kho", icon: ArrowLeftRight },
  { to: "/kiem-ke", label: "Kiểm kê", icon: ClipboardCheck },
  { to: "/nha-cung-cap", label: "Nhà cung cấp", icon: Truck, group: "Quản lý" },
  { to: "/bao-cao", label: "Báo cáo", icon: FileBarChart },
  { to: AppRoute.Users, label: "Người dùng", icon: UsersRound, permissions: [Permission.UsersRead, Permission.UsersWrite] },
  { to: AppRoute.Groups, label: "Nhóm người dùng", icon: ShieldCheck, permissions: [Permission.GroupsRead, Permission.GroupsWrite] },
  { to: AppRoute.Shifts, label: "Ca làm việc", icon: Clock3, permissions: [Permission.ShiftsRead, Permission.ShiftsWrite] },
  { to: AppRoute.Warehouses, label: "Kho/cửa hàng", icon: Building2, permissions: [Permission.WarehousesRead, Permission.WarehousesWrite] },
] as const;

export const pageTitle = (path: string) =>
  path === "/" ? "Tổng quan kho" : (navItems.find((n) => n.to === path)?.label ?? "");
