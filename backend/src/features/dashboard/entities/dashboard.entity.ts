export const AttentionStatus = { Out: "out", Low: "low" } as const;
export type AttentionStatus = (typeof AttentionStatus)[keyof typeof AttentionStatus];

export const NotificationKind = { OutOfStock: "out_of_stock" } as const;
export type NotificationKind = (typeof NotificationKind)[keyof typeof NotificationKind];

export interface DashboardKpis {
  /** Số SKU đang có tồn (> 0) trong phạm vi kho đang xem. */
  skuInStock: number;
  /** Tổng số SKU (mã hàng) trong danh mục, chưa xóa; không phụ thuộc kho. */
  skuTotal: number;
  /** Tổng số sản phẩm trong danh mục (chưa xóa). */
  productTotal: number;
  stockValue: number;
  lowCount: number;
  outCount: number;
}

/** Biểu đồ gom theo ngày hay theo tháng. */
export type Granularity = "day" | "month";

/** `date` là yyyy-MM-dd; với `month` là ngày đầu tháng. */
export interface DashboardMovementDay { date: string; inbound: number; outbound: number }

/** Phiếu nhập hoàn tất mới tạo gần đây. `createdAt` là thời điểm tạo phiếu (ISO). */
export interface DashboardRecentReceipt {
  id: string;
  code: string;
  party: string;
  warehouseName: string;
  createdAt: string;
  quantity: number;
}

/**
 * Số tem RFID theo trạng thái. Chỉ tem "Trong kho" gắn với kho nên tính theo kho đang xem;
 * các trạng thái còn lại không gắn kho nên tính toàn hệ thống.
 */
export interface DashboardRfid { created: number; inStock: number; sold: number; lost: number; void: number }

export interface DashboardValueGroup { groupId: string | null; name: string; value: number }

export interface DashboardAttentionItem {
  skuId: string;
  skuCode: string;
  skuName: string;
  warehouseId: string;
  warehouseName: string;
  unit: string;
  quantity: number;
  minStock: number;
  status: AttentionStatus;
}

export interface DashboardOverview {
  updatedAt: string;
  kpis: DashboardKpis;
  /** Khoảng thời gian thực sự đã dùng (yyyy-MM-dd). */
  dateFrom: string;
  dateTo: string;
  granularity: Granularity;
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
  kind: NotificationKind;
  title: string;
  description: string;
}
