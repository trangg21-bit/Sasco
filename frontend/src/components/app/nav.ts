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
  { to: "/products", label: "Hàng hóa", icon: Package },
  { to: "/inventory", label: "Tồn kho", icon: Boxes },
  { to: "/receipts", label: "Nhập kho", icon: ArrowDownToLine, group: "Nghiệp vụ" },
  { to: "/issues", label: "Xuất kho", icon: ArrowUpFromLine },
  { to: "/transfers", label: "Điều chuyển kho", icon: ArrowLeftRight },
  { to: "/inventory-audit", label: "Kiểm kê", icon: ClipboardCheck },
  { to: "/suppliers", label: "Nhà cung cấp", icon: Truck, group: "Quản lý" },
  { to: "/reports", label: "Báo cáo", icon: FileBarChart },
  {
    to: AppRoute.Users,
    label: "Người dùng",
    icon: UsersRound,
    permissions: [Permission.UsersRead, Permission.UsersWrite],
  },
  {
    to: AppRoute.Groups,
    label: "Nhóm người dùng",
    icon: ShieldCheck,
    permissions: [Permission.GroupsRead, Permission.GroupsWrite],
  },
  {
    to: AppRoute.Shifts,
    label: "Ca làm việc",
    icon: Clock3,
    permissions: [Permission.ShiftsRead, Permission.ShiftsWrite],
  },
  {
    to: AppRoute.Warehouses,
    label: "Kho/cửa hàng",
    icon: Building2,
    permissions: [Permission.WarehousesRead, Permission.WarehousesWrite],
  },
] as const;

export const pageTitle = (path: string) =>
  path === "/" ? "Tổng quan kho" : (navItems.find((n) => n.to === path)?.label ?? "");
