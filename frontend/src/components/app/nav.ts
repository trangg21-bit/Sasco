import {
  LayoutDashboard,
  Package,
  ArrowDownToLine,
  ClipboardCheck,
  UsersRound,
  ShieldCheck,
  Clock3,
  Building2,
  ScanBarcode,
  Tag,
  PackageCheck,
  Layers,
  Shapes,
  Ruler,
  FolderTree,
} from "lucide-react";
import { AppRoute, Permission } from "@/lib/admin-api";
import { NavGroupKey, NavSection } from "./nav-groups";

export const navItems = [
  { to: AppRoute.Overview, label: "Tổng quan", icon: LayoutDashboard },

  { to: AppRoute.Users, label: "Người dùng", icon: UsersRound, section: NavSection.Admin, permissions: [Permission.UsersRead, Permission.UsersWrite] },
  { to: AppRoute.Groups, label: "Nhóm người dùng", icon: ShieldCheck, section: NavSection.Admin, permissions: [Permission.GroupsRead, Permission.GroupsWrite] },
  { to: AppRoute.Shifts, label: "Ca làm việc", icon: Clock3, section: NavSection.Admin, permissions: [Permission.ShiftsRead, Permission.ShiftsWrite] },
  { to: AppRoute.Warehouses, label: "Kho/cửa hàng", icon: Building2, section: NavSection.Admin, permissions: [Permission.WarehousesRead, Permission.WarehousesWrite] },

  { to: AppRoute.ProductTypes, label: "Loại hàng hóa", icon: Shapes, section: NavSection.Catalog, parent: NavGroupKey.Categories, permissions: [Permission.CategoriesRead, Permission.CategoriesWrite] },
  { to: AppRoute.ProductGroups, label: "Nhóm hàng hóa", icon: FolderTree, section: NavSection.Catalog, parent: NavGroupKey.Categories, permissions: [Permission.CategoriesRead, Permission.CategoriesWrite] },
  { to: AppRoute.Units, label: "Đơn vị tính", icon: Ruler, section: NavSection.Catalog, parent: NavGroupKey.Categories, permissions: [Permission.CategoriesRead, Permission.CategoriesWrite] },
  { to: AppRoute.Products, label: "Quản lý sản phẩm", icon: Package, section: NavSection.Catalog, permissions: [Permission.ProductsRead, Permission.ProductsWrite] },
  { to: AppRoute.Skus, label: "Quản lý SKU", icon: Layers, section: NavSection.Catalog, permissions: [Permission.SkusRead, Permission.SkusWrite] },

  { to: AppRoute.Rfid, label: "RFID", icon: ScanBarcode, section: NavSection.Receiving, permissions: [Permission.RfidRead, Permission.RfidWrite] },
  { to: AppRoute.LabelTemplates, label: "Cấu hình tem", icon: Tag, section: NavSection.Receiving, permissions: [Permission.LabelsRead, Permission.LabelsWrite] },
  { to: AppRoute.Receipts, label: "Quản lý phiếu nhập", icon: ArrowDownToLine, section: NavSection.Receiving, permissions: [Permission.ReceiptsRead, Permission.ReceiptsWrite] },
  { to: AppRoute.InventoryMovements, label: "Cập nhật tồn kho", icon: PackageCheck, section: NavSection.Receiving, permissions: [Permission.InventoryRead] },

  { to: AppRoute.InventoryAudit, label: "Kiểm kê", icon: ClipboardCheck, section: NavSection.Stocktake },
] as const;

/** Trang tạm ẩn khỏi menu (còn dùng dữ liệu mẫu) nhưng vẫn vào được bằng đường dẫn; giữ tiêu đề cho thanh trên. */
const unlistedPageTitles: Record<string, string> = {
  [AppRoute.Inventory]: "Tồn kho",
  [AppRoute.Issues]: "Xuất kho",
  [AppRoute.Transfers]: "Điều chuyển kho",
  [AppRoute.Suppliers]: "Nhà cung cấp",
  [AppRoute.Reports]: "Báo cáo",
};

export const pageTitle = (path: string) =>
  path === AppRoute.Overview ? "Tổng quan kho" : (navItems.find((n) => n.to === path)?.label ?? unlistedPageTitles[path] ?? "");
