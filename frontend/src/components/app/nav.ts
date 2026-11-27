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
  LockKeyhole,
  ShieldAlert,
  Video,
  ShoppingCart,
  Receipt,
} from "lucide-react";
import { AppRoute, Permission } from "@/lib/admin-api";
import { NavGroupKey, NavSection } from "./nav-groups";
import { AUDIT_SCREENS, AuditTab } from "@/constants/inventory-audit.constants";

const auditIcons = {
  [AuditTab.Workspace]: ClipboardCheck,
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

  {
    to: AppRoute.Pos,
    label: "Bán hàng miễn thuế",
    icon: ShoppingCart,
    section: NavSection.Sales,
    permissions: [Permission.PosSell],
  },
  {
    to: AppRoute.PosOrders,
    label: "Lịch sử đơn hàng",
    icon: Receipt,
    section: NavSection.Sales,
    permissions: [Permission.PosSell],
  },

  ...inventoryAuditNav,

  {
    to: AppRoute.Products,
    label: "Quản lý sản phẩm",
    icon: Package,
    section: NavSection.ProductsRfid,
    permissions: [Permission.ProductsRead, Permission.ProductsWrite],
  },
  {
    to: AppRoute.Rfid,
    label: "Quản lý RFID",
    icon: ScanBarcode,
    section: NavSection.ProductsRfid,
    permissions: [Permission.RfidRead, Permission.RfidWrite],
  },
  {
    to: AppRoute.LabelTemplates,
    label: "Cấu hình tem",
    icon: Layers,
    section: NavSection.ProductsRfid,
    permissions: [Permission.LabelsRead, Permission.LabelsWrite],
  },
  {
    to: AppRoute.Receipts,
    label: "Quản lý phiếu nhập",
    icon: ArrowDownToLine,
    section: NavSection.ProductsRfid,
    permissions: [Permission.ReceiptsRead, Permission.ReceiptsWrite],
  },
  {
    to: AppRoute.InventoryMovements,
    label: "Theo dõi tồn kho",
    icon: PackageCheck,
    section: NavSection.ProductsRfid,
    permissions: [Permission.InventoryRead],
  },

  {
    to: AppRoute.RfidGate,
    label: "Giám sát cổng ra",
    icon: ShieldAlert,
    section: NavSection.Monitoring,
    permissions: [Permission.RfidRead],
  },
  {
    to: AppRoute.Cameras,
    label: "Giám sát camera",
    icon: Video,
    section: NavSection.Monitoring,
    permissions: [Permission.RfidRead],
  },

  {
    to: AppRoute.Users,
    label: "Người dùng",
    icon: UsersRound,
    section: NavSection.Admin,
    permissions: [Permission.UsersRead, Permission.UsersWrite],
  },
  {
    to: AppRoute.Groups,
    label: "Nhóm người dùng",
    icon: ShieldCheck,
    section: NavSection.Admin,
    permissions: [Permission.GroupsRead, Permission.GroupsWrite],
  },
  {
    to: AppRoute.Shifts,
    label: "Ca làm việc",
    icon: Clock3,
    section: NavSection.Admin,
    permissions: [Permission.ShiftsRead, Permission.ShiftsWrite],
  },
  {
    to: AppRoute.Warehouses,
    label: "Kho/cửa hàng",
    icon: Building2,
    section: NavSection.Admin,
    permissions: [Permission.WarehousesRead, Permission.WarehousesWrite],
  },
  {
    to: AppRoute.ProductTypes,
    label: "Loại hàng hóa",
    icon: Shapes,
    section: NavSection.Admin,
    parent: NavGroupKey.Categories,
    permissions: [Permission.CategoriesRead, Permission.CategoriesWrite],
  },
  {
    to: AppRoute.ProductGroups,
    label: "Nhóm hàng hóa",
    icon: FolderTree,
    section: NavSection.Admin,
    parent: NavGroupKey.Categories,
    permissions: [Permission.CategoriesRead, Permission.CategoriesWrite],
  },
  {
    to: AppRoute.Units,
    label: "Đơn vị tính",
    icon: Ruler,
    section: NavSection.Admin,
    parent: NavGroupKey.Categories,
    permissions: [Permission.CategoriesRead, Permission.CategoriesWrite],
  },
] as const;

/** Trang tạm ẩn khỏi menu (còn dùng dữ liệu mẫu) nhưng vẫn vào được bằng đường dẫn; giữ tiêu đề cho thanh trên. */
const unlistedPageTitles: Record<string, string> = {
  [AppRoute.Inventory]: "Tồn kho",
  [AppRoute.Issues]: "Xuất kho",
  [AppRoute.Transfers]: "Điều chuyển kho",
  [AppRoute.Suppliers]: "Nhà cung cấp",
  [AppRoute.Reports]: "Báo cáo",
  [AppRoute.Skus]: "Quản lý SKU",
  [AppRoute.PosPayments]: "Nhật ký thanh toán",
  [AppRoute.InventoryAuditOpening]: "Kiểm kê & đối chiếu",
  [AppRoute.InventoryAuditSales]: "Kiểm kê & đối chiếu",
  [AppRoute.InventoryAuditExpected]: "Kiểm kê & đối chiếu",
  [AppRoute.InventoryAuditScan]: "Kiểm kê & đối chiếu",
  [AppRoute.InventoryAuditDifferences]: "Kiểm kê & đối chiếu",
};

export const pageTitle = (path: string) =>
  path === AppRoute.Overview
    ? "Tổng quan kho"
    : (navItems.find((n) => n.to === path)?.label ??
      inventoryAuditNav.find((n) => n.to === path)?.label ??
      unlistedPageTitles[path] ??
      "");
