import { useRef, useState, useMemo } from "react";
import { Receipt, Eye, Printer } from "lucide-react";
import { SubHeader, CommonTable, FilterBar, type CommonTableHandle, type FilterField, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useWorkspace } from "@/components/app/workspace";
import { api, type SalesOrderView, PosOrderStatus } from "@/lib/admin-api";
import { pageOf } from "@/lib/paged";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ReceiptDialog } from "./components/ReceiptDialog";

export interface OrderItemRow {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  cashierId: string;
  cashierName: string;
  status: string;
  currency: string;
  totalAmount: number;
  paidAt: string | null;
  passengerName: string | null;
  passportNumber: string | null;
  passengerType: string | null;
  flightNumber: string | null;
  flightDestination: string | null;
  createdAt: string;
  lineCount: number;
  itemCount: number;
}

const STATUS_LABELS: Record<string, string> = {
  [PosOrderStatus.Draft]: "Đang tạo đơn",
  [PosOrderStatus.PendingPayment]: "Chờ thanh toán",
  [PosOrderStatus.Paid]: "Đã thanh toán",
  [PosOrderStatus.Cancelled]: "Đã hủy",
};

export function PosOrdersPage() {
  const { warehouse } = useWorkspace();
  const activeWarehouseId = warehouse !== "all" ? warehouse : "";

  const table = useRef<CommonTableHandle<OrderItemRow>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<SalesOrderView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<SalesOrderView | null>(null);

  const filterFields = useMemo<FilterField[]>(() => [
    {
      key: "q",
      label: "Tìm kiếm",
      type: "text",
      placeholder: "Mã đơn, khách hàng, số hộ chiếu, số bay...",
      className: "w-80",
    },
    {
      key: "status",
      label: "Trạng thái",
      type: "select",
      options: [
        { value: "all", label: "Tất cả trạng thái" },
        { value: PosOrderStatus.Paid, label: "Đã thanh toán" },
        { value: PosOrderStatus.PendingPayment, label: "Chờ thanh toán" },
        { value: PosOrderStatus.Draft, label: "Đang tạo đơn" },
        { value: PosOrderStatus.Cancelled, label: "Đã hủy" },
      ],
    },
  ], []);

  const openDetail = async (orderId: string) => {
    setSelectedOrderId(orderId);
    setDetailLoading(true);
    try {
      const data = await api<SalesOrderView>(`/pos/orders/${orderId}`);
      setOrderDetail(data);
    } catch (e) {
      console.error(e);
    } finally {
      setDetailLoading(false);
    }
  };

  const openReceipt = async (orderId: string) => {
    try {
      const data = await api<SalesOrderView>(`/pos/orders/${orderId}`);
      setReceiptOrder(data);
    } catch (e) {
      console.error(e);
    }
  };

  const columns: TableColumn<OrderItemRow>[] = [
    {
      key: "code",
      title: "Mã đơn hàng",
      primary: true,
      allowCopy: true,
      render: (r) => <span className="font-mono font-medium text-primary">{r.code}</span>,
    },
    {
      key: "createdAt",
      title: "Thời gian",
      render: (r) => (
        <span className="text-xs text-muted-foreground">
          {new Date(r.createdAt).toLocaleString("vi-VN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      ),
    },
    {
      key: "passengerName",
      title: "Khách hàng & Chuyến bay",
      render: (r) => (
        <div className="flex flex-col text-xs">
          <span className="font-medium text-slate-800">{r.passengerName || "Khách lẻ"}</span>
          <span className="text-muted-foreground">
            {r.passportNumber ? `HC: ${r.passportNumber}` : ""}
            {r.flightNumber ? ` · Chuyến: ${r.flightNumber}` : ""}
          </span>
        </div>
      ),
    },
    {
      key: "warehouseName",
      title: "Cửa hàng",
      render: (r) => <span className="text-xs text-slate-700">{r.warehouseName}</span>,
    },
    {
      key: "totalAmount",
      title: "Tổng tiền",
      render: (r) => (
        <span className="font-semibold text-slate-900">
          {new Intl.NumberFormat("vi-VN").format(r.totalAmount)} ₫
        </span>
      ),
    },
    {
      key: "itemCount",
      title: "Số lượng",
      render: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.itemCount} món ({r.lineCount} dòng)
        </span>
      ),
    },
    {
      key: "status",
      title: "Trạng thái",
      render: (r) => {
        const label = STATUS_LABELS[r.status] || r.status;
        return <StatusBadge status={label} />;
      },
    },
  ];

  const rowActions: RowAction<OrderItemRow>[] = [
    {
      key: "view",
      label: "Xem chi tiết",
      icon: <Eye />,
      onClick: (r) => openDetail(r.id),
    },
    {
      key: "receipt",
      label: "In biên lai",
      icon: <Printer />,
      hide: (r) => r.status !== PosOrderStatus.Paid,
      onClick: (r) => openReceipt(r.id),
    },
  ];

  return (
    <>
      <SubHeader
        title="Lịch sử đơn hàng POS"
        description="Tra cứu, kiểm tra danh sách đơn bán hàng miễn thuế tại quầy và in lại biên lai"
        icon={<Receipt className="size-5.5 text-white" />}
        actions={[]}
      />

      <Panel>
        <FilterBar filters={filterFields} onSearch={setFilters} />
        <CommonTable<OrderItemRow>
          ref={table}
          rowKey="id"
          columns={columns}
          params={{ ...filters, warehouseId: activeWarehouseId }}
          minWidth={980}
          actions={rowActions}
          onRowClick={(r) => openDetail(r.id)}
          fetcher={async (req) => {
            const p = pageOf(req);
            const params = new URLSearchParams();
            params.set("page", String(p.page));
            params.set("pageSize", String(p.pageSize));
            if (req.q?.trim()) params.set("q", req.q.trim());
            if (req.status && req.status !== "all") params.set("status", String(req.status));
            if (activeWarehouseId) params.set("warehouseId", activeWarehouseId);

            const res = await api<{ items: OrderItemRow[]; total: number; page: number; pageSize: number }>(
              `/pos/orders?${params.toString()}`
            );
            return { totalCount: res.total, items: res.items };
          }}
        />
      </Panel>

      {/* Chi tiết đơn hàng Dialog */}
      <Dialog open={!!selectedOrderId} onOpenChange={(open) => !open && setSelectedOrderId(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-6">
              <span>Chi tiết đơn hàng {orderDetail?.code}</span>
              {orderDetail && (
                <StatusBadge status={STATUS_LABELS[orderDetail.status] || orderDetail.status} />
              )}
            </DialogTitle>
          </DialogHeader>

          {detailLoading || !orderDetail ? (
            <div className="py-12 text-center text-sm text-muted-foreground">Đang tải thông tin đơn hàng...</div>
          ) : (
            <div className="flex flex-col gap-4 text-xs">
              {/* Thông tin chung */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div>
                  <span className="text-muted-foreground">Khách hàng:</span>
                  <p className="font-semibold text-slate-900">{orderDetail.passengerName || "Khách lẻ"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Số hộ chiếu:</span>
                  <p className="font-mono font-medium text-slate-900">{orderDetail.passportNumber || "—"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Chuyến bay:</span>
                  <p className="font-semibold text-slate-900">
                    {orderDetail.flightNumber || "—"} {orderDetail.flightDestination ? `(${orderDetail.flightDestination})` : ""}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Thu ngân:</span>
                  <p className="font-medium text-slate-900">{orderDetail.cashierName}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Cửa hàng:</span>
                  <p className="font-medium text-slate-900">{orderDetail.warehouseName}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Thời gian tạo:</span>
                  <p className="font-medium text-slate-900">
                    {new Date(orderDetail.createdAt).toLocaleString("vi-VN")}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Loại hành khách:</span>
                  <p className="font-medium text-slate-900 capitalize">
                    {orderDetail.passengerType === "departure" ? "Xuất cảnh" : orderDetail.passengerType === "transit" ? "Quá cảnh" : "Nhập cảnh"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Tổng tiền:</span>
                  <p className="font-bold text-sm text-primary">
                    {new Intl.NumberFormat("vi-VN").format(orderDetail.totalAmount)} ₫
                  </p>
                </div>
              </div>

              {/* Danh sách mặt hàng */}
              <div>
                <h4 className="font-semibold text-slate-800 mb-2">Danh sách sản phẩm & mã RFID</h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3 text-left">Sản phẩm / SKU</th>
                        <th className="py-2 px-3 text-right">Số lượng</th>
                        <th className="py-2 px-3 text-right">Đơn giá</th>
                        <th className="py-2 px-3 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orderDetail.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 px-3">
                            <p className="font-medium text-slate-900">{l.productName}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              SKU: {l.skuCode} {l.barcode ? `· Barcode: ${l.barcode}` : ""}
                            </p>
                            {l.tags && l.tags.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {l.tags.map((t) => (
                                  <span key={t.id} className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
                                    {t.epc}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium">{l.quantity}</td>
                          <td className="py-2.5 px-3 text-right text-muted-foreground">
                            {new Intl.NumberFormat("vi-VN").format(l.unitPrice)} ₫
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                            {new Intl.NumberFormat("vi-VN").format(l.lineTotal)} ₫
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Lịch sử thanh toán */}
              {orderDetail.payments && orderDetail.payments.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-800 mb-2">Lịch sử thanh toán</h4>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full border-collapse">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 text-left">Thời gian</th>
                          <th className="py-2 px-3 text-left">Phương thức</th>
                          <th className="py-2 px-3 text-right">Số tiền</th>
                          <th className="py-2 px-3 text-left">Trạng thái</th>
                          <th className="py-2 px-3 text-left">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {orderDetail.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 text-muted-foreground">
                              {new Date(p.attemptedAt).toLocaleTimeString("vi-VN")}
                            </td>
                            <td className="py-2 px-3 font-medium">
                              {p.paymentMethod === "qr" ? "QR Ví điện tử" : "Thẻ ngân hàng"}
                            </td>
                            <td className="py-2 px-3 text-right font-medium">
                              {new Intl.NumberFormat("vi-VN").format(p.amount)} ₫
                            </td>
                            <td className="py-2 px-3">
                              <StatusBadge status={p.status === "success" ? "Thành công" : p.status === "failed" ? "Bị từ chối" : "Đang xử lý"} />
                            </td>
                            <td className="py-2 px-3 text-muted-foreground text-[11px]">
                              {p.referenceCode && <span>Mã: {p.referenceCode}</span>}
                              {p.failureReason && <span className="text-destructive"> ({p.failureReason})</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="mt-4 gap-2">
            {orderDetail?.status === PosOrderStatus.Paid && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setReceiptOrder(orderDetail);
                }}
              >
                <Printer className="size-4 mr-1.5" /> Xem / In biên lai
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedOrderId(null)}>
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* In biên lai */}
      {receiptOrder && (
        <ReceiptDialog
          order={receiptOrder}
          open={!!receiptOrder}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </>
  );
}
