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
  Boxes,
  ShoppingBag,
  ScanLine,
  TriangleAlert,
  LockKeyhole,
  ShieldAlert,
  Video,
  ShoppingCart,
  Receipt,
  CreditCard,
} from "lucide-react";
import { AppRoute, Permission } from "@/lib/admin-api";
import { NavGroupKey, NavSection } from "./nav-groups";
import { AUDIT_SCREENS, AuditTab } from "@/constants/inventory-audit.constants";

const auditIcons = {
  [AuditTab.Opening]: Boxes,
  [AuditTab.Sales]: ShoppingBag,
  [AuditTab.Expected]: ClipboardCheck,
  [AuditTab.Scan]: ScanLine,
  [AuditTab.Differences]: TriangleAlert,
  [AuditTab.Handover]: LockKeyhole,
} as const;

export const inventoryAuditNav = [
  {
    to: AppRoute.InventoryAuditSessions,
    label: "Quản lý phiên giao ca",
    icon: Clock3,
    section: NavSection.Stocktake,
    permissions: [Permission.AuditsRead],
  },
  ...AUDIT_SCREENS.map(({ to, label, screen }) => ({
    to,
    label,
    icon: auditIcons[screen],
    section: NavSection.Stocktake,
    permissions: [Permission.AuditsRead],
  })),
] as const;

export const navItems = [
  { to: AppRoute.Overview, label: "Tổng quan", icon: LayoutDashboard },

  { to: AppRoute.Pos, label: "Bán hàng miễn thuế", icon: ShoppingCart, section: NavSection.Sales, permissions: [Permission.PosSell] },
  { to: AppRoute.PosOrders, label: "Lịch sử đơn hàng", icon: Receipt, section: NavSection.Sales, permissions: [Permission.PosSell] },
  { to: AppRoute.PosPayments, label: "Nhật ký thanh toán", icon: CreditCard, section: NavSection.Sales, permissions: [Permission.PosSell] },

  { to: AppRoute.ProductTypes, label: "Loại hàng hóa", icon: Shapes, section: NavSection.Catalog, parent: NavGroupKey.Categories, permissions: [Permission.CategoriesRead, Permission.CategoriesWrite] },
  { to: AppRoute.ProductGroups, label: "Nhóm hàng hóa", icon: FolderTree, section: NavSection.Catalog, parent: NavGroupKey.Categories, permissions: [Permission.CategoriesRead, Permission.CategoriesWrite] },
  { to: AppRoute.Units, label: "Đơn vị tính", icon: Ruler, section: NavSection.Catalog, parent: NavGroupKey.Categories, permissions: [Permission.CategoriesRead, Permission.CategoriesWrite] },
  { to: AppRoute.Products, label: "Quản lý sản phẩm", icon: Package, section: NavSection.Catalog, permissions: [Permission.ProductsRead, Permission.ProductsWrite] },
  { to: AppRoute.Skus, label: "Quản lý SKU", icon: Layers, section: NavSection.Catalog, permissions: [Permission.SkusRead, Permission.SkusWrite] },

  { to: AppRoute.Rfid, label: "RFID", icon: ScanBarcode, section: NavSection.Receiving, permissions: [Permission.RfidRead, Permission.RfidWrite] },
  { to: AppRoute.LabelTemplates, label: "Cấu hình tem", icon: Tag, section: NavSection.Receiving, permissions: [Permission.LabelsRead, Permission.LabelsWrite] },
  { to: AppRoute.Receipts, label: "Quản lý phiếu nhập", icon: ArrowDownToLine, section: NavSection.Receiving, permissions: [Permission.ReceiptsRead, Permission.ReceiptsWrite] },
  { to: AppRoute.InventoryMovements, label: "Theo dõi tồn kho", icon: PackageCheck, section: NavSection.Receiving, permissions: [Permission.InventoryRead] },

  { to: AppRoute.RfidGate, label: "Giám sát cổng ra", icon: ShieldAlert, section: NavSection.Monitoring, permissions: [Permission.RfidRead] },
  { to: AppRoute.Cameras, label: "Giám sát camera", icon: Video, section: NavSection.Monitoring, permissions: [Permission.RfidRead] },

  ...inventoryAuditNav,

  { to: AppRoute.Users, label: "Người dùng", icon: UsersRound, section: NavSection.Admin, permissions: [Permission.UsersRead, Permission.UsersWrite] },
  { to: AppRoute.Groups, label: "Nhóm người dùng", icon: ShieldCheck, section: NavSection.Admin, permissions: [Permission.GroupsRead, Permission.GroupsWrite] },
  { to: AppRoute.Shifts, label: "Ca làm việc", icon: Clock3, section: NavSection.Admin, permissions: [Permission.ShiftsRead, Permission.ShiftsWrite] },
  { to: AppRoute.Warehouses, label: "Kho/cửa hàng", icon: Building2, section: NavSection.Admin, permissions: [Permission.WarehousesRead, Permission.WarehousesWrite] },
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
  path === AppRoute.Overview
    ? "Tổng quan kho"
    : (navItems.find((n) => n.to === path)?.label ??
      inventoryAuditNav.find((n) => n.to === path)?.label ??
      unlistedPageTitles[path] ??
      "");
