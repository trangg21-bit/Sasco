export enum DashboardAttentionStatus {
  Out = "out",
  Low = "low",
}

export enum DashboardNotificationKind {
  OutOfStock = "out_of_stock",
}

export interface DashboardKpis {
  skuInStock: number;
  skuTotal: number;
  /** Tổng số sản phẩm trong danh mục (chưa xóa). */
  productTotal: number;
  stockValue: number;
  lowCount: number;
  outCount: number;
}

export interface DashboardMovementDay {
  /** yyyy-MM-dd */
  date: string;
  inbound: number;
  outbound: number;
}

/** Phiếu nhập hoàn tất mới tạo gần đây; `createdAt` là thời điểm tạo phiếu (ISO). */
export interface DashboardRecentReceipt {
  id: string;
  code: string;
  party: string;
  warehouseName: string;
  createdAt: string;
  quantity: number;
}

/** Số tem RFID theo trạng thái; "Trong kho" theo kho đang xem, các trạng thái khác toàn hệ thống. */
export interface DashboardRfid {
  created: number;
  inStock: number;
  sold: number;
  lost: number;
  void: number;
}

export interface DashboardValueGroup {
  groupId: string | null;
  name: string;
  value: number;
}

export interface DashboardAttentionItem {
  skuId: string;
  skuCode: string;
  skuName: string;
  warehouseId: string;
  warehouseName: string;
  unit: string;
  quantity: number;
  minStock: number;
  status: DashboardAttentionStatus;
}

/** Biểu đồ gom theo ngày hay theo tháng (với tháng, `date` là ngày đầu tháng). */
export type DashboardGranularity = "day" | "month";

export interface DashboardOverview {
  updatedAt: string;
  /** Khoảng thời gian thực sự đã dùng, yyyy-MM-dd. */
  dateFrom: string;
  dateTo: string;
  granularity: DashboardGranularity;
  kpis: DashboardKpis;
  movements: DashboardMovementDay[];
  inboundTotal: number;
  outboundTotal: number;
  recentReceipts: DashboardRecentReceipt[];
  rfid: DashboardRfid;
  valueByGroup: DashboardValueGroup[];
  attention: { total: number; items: DashboardAttentionItem[] };
}

export interface DashboardNotification {
  id: string;
  kind: DashboardNotificationKind;
  title: string;
  description: string;
}

/** Chọn `days` (7 / 14) hoặc cả `dateFrom` và `dateTo` (yyyy-MM-dd, tối đa 366 ngày). */
export interface DashboardOverviewParams {
  warehouseId?: string | undefined;
  days?: number | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
}
