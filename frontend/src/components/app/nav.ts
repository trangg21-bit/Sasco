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
} from "lucide-react";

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
  { to: "/nguoi-dung", label: "Người dùng & phân quyền", icon: UsersRound },
] as const;

export const pageTitle = (path: string) =>
  path === "/" ? "Tổng quan kho" : (navItems.find((n) => n.to === path)?.label ?? "");
