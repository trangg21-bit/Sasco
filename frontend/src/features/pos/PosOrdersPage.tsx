import { useRef, useState, useMemo } from "react";
import { Receipt, Eye, Printer, Ban, FileText, ShoppingCart, CreditCard } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { OrderPaymentsDialog } from "./components/OrderPaymentsDialog";
import { SubHeader, CommonTable, FilterBar, ConfirmDialog, type CommonTableHandle, type FilterField, type FilterValues, type RowAction, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useWorkspace } from "@/components/app/workspace";
import { api, type SalesOrderView, PosOrderStatus } from "@/lib/admin-api";
import { pageOf } from "@/lib/paged";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ReceiptDialog } from "./components/ReceiptDialog";
import { toast } from "sonner";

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
  [PosOrderStatus.Draft]: "Lưu nháp",
  [PosOrderStatus.PendingPayment]: "Chờ thanh toán",
  [PosOrderStatus.Paid]: "Đã thanh toán",
  [PosOrderStatus.Cancelled]: "Đã hủy",
};

export function PosOrdersPage() {
  const navigate = useNavigate();
  const { warehouse } = useWorkspace();
  const activeWarehouseId = warehouse !== "all" ? warehouse : "";

  const table = useRef<CommonTableHandle<OrderItemRow>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<SalesOrderView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<SalesOrderView | null>(null);
  const [printMode, setPrintMode] = useState<"invoice" | "receipt">("receipt");
  const [cancellingOrder, setCancellingOrder] = useState<OrderItemRow | null>(null);
  const [selectedPaymentOrder, setSelectedPaymentOrder] = useState<OrderItemRow | null>(null);

  const handleCancelOrder = async () => {
    if (!cancellingOrder) return;
    try {
      await api<SalesOrderView>(`/pos/orders/${cancellingOrder.id}/cancel`, "POST");
      toast.success(`Đã hủy đơn hàng ${cancellingOrder.code}`);
      table.current?.reloadCurrentPage();
    } catch (e: any) {
      toast.error(e.message ?? "Không thể hủy đơn hàng");
    } finally {
      setCancellingOrder(null);
    }
  };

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
        { value: PosOrderStatus.Draft, label: "Lưu nháp" },
        { value: PosOrderStatus.PendingPayment, label: "Chờ thanh toán" },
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

  const openReceipt = async (orderId: string, mode: "invoice" | "receipt" = "receipt") => {
    try {
      const data = await api<SalesOrderView>(`/pos/orders/${orderId}`);
      setPrintMode(mode);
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
      key: "payments",
      label: "Nhật ký thanh toán",
      icon: <CreditCard />,
      onClick: (r) => setSelectedPaymentOrder(r),
    },
    {
      key: "resume",
      label: "Tiếp tục bán hàng tại POS",
      icon: <ShoppingCart />,
      hide: (r) => r.status !== PosOrderStatus.Draft && r.status !== PosOrderStatus.PendingPayment,
      onClick: (r) => void navigate({ to: "/pos", search: { orderId: r.id } }),
    },
    {
      key: "invoice",
      label: "In hóa đơn",
      icon: <FileText />,
      hide: (r) => r.status !== PosOrderStatus.Paid,
      onClick: (r) => openReceipt(r.id, "invoice"),
    },
    {
      key: "receipt",
      label: "In biên lai",
      icon: <Printer />,
      hide: (r) => r.status !== PosOrderStatus.Paid,
      onClick: (r) => openReceipt(r.id, "receipt"),
    },
    {
      key: "cancel",
      label: "Hủy đơn hàng",
      icon: <Ban />,
      variant: "destructive",
      hide: (r) => r.status === PosOrderStatus.Paid || r.status === PosOrderStatus.Cancelled,
      onClick: (r) => setCancellingOrder(r),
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
            const r = req as Record<string, any>;
            const p = pageOf(req);
            const params = new URLSearchParams();
            params.set("page", String(p.page));
            params.set("pageSize", String(p.pageSize));
            if (typeof r["q"] === "string" && r["q"].trim()) params.set("q", r["q"].trim());
            if (typeof r["status"] === "string" && r["status"] !== "all") params.set("status", r["status"]);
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
        <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl border border-slate-200 shadow-xl outline-none focus:outline-none focus-visible:outline-none">
          <DialogHeader className="shrink-0 border-b border-slate-100 px-6 py-4 pr-12">
            <DialogTitle className="flex items-center justify-between pr-8">
              <span className="text-base font-bold text-slate-900">Chi tiết đơn hàng {orderDetail?.code}</span>
              {orderDetail && (
                <StatusBadge status={STATUS_LABELS[orderDetail.status] || orderDetail.status} />
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">

          {detailLoading || !orderDetail ? (
            <div className="py-12 text-center text-sm text-muted-foreground">Đang tải thông tin đơn hàng...</div>
          ) : (
            <div className="flex flex-col gap-5 text-xs">
              {/* Thông tin chung: Không gian rộng rãi, thoáng đãng */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3.5 bg-slate-50/90 p-4.5 rounded-xl border border-slate-200/80 shadow-xs">
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Khách hàng:</span>
                  <p className="font-semibold text-slate-900 text-xs">{orderDetail.passengerName || "Khách lẻ"}</p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Số hộ chiếu:</span>
                  <p className="font-mono font-medium text-slate-900 text-xs">{orderDetail.passportNumber || "—"}</p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Chuyến bay:</span>
                  <p className="font-semibold text-slate-900 text-xs">
                    {orderDetail.flightNumber || "—"} {orderDetail.flightDestination ? `(${orderDetail.flightDestination})` : ""}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Thu ngân:</span>
                  <p className="font-medium text-slate-900 text-xs">{orderDetail.cashierName}</p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Cửa hàng:</span>
                  <p className="font-medium text-slate-900 text-xs">{orderDetail.warehouseName}</p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Thời gian tạo:</span>
                  <p className="font-medium text-slate-900 text-xs">
                    {new Date(orderDetail.createdAt).toLocaleString("vi-VN")}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Loại hành khách:</span>
                  <p className="font-medium text-slate-900 capitalize text-xs">
                    {orderDetail.passengerType === "departure" ? "Xuất cảnh" : orderDetail.passengerType === "transit" ? "Quá cảnh" : "Nhập cảnh"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-0.5">Tổng tiền:</span>
                  <p className="font-bold text-sm text-[#1657CB]">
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
                            <p className="font-medium text-slate-900">{l.skuName}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              SKU: {l.skuCode}
                            </p>
                            {l.epcs && l.epcs.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {l.epcs.map((epc) => (
                                  <span key={epc} className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
                                    {epc}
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
                        {orderDetail.payments.map((p) => {
                          const isQr = (p.method || (p as any).paymentMethod) === "qr";
                          const statusLabel =
                            p.status === "success"
                              ? "Thành công"
                              : p.status === "failed"
                              ? "Bị từ chối"
                              : p.status === "cancelled"
                              ? "Đã hủy"
                              : "Đang xử lý";
                          return (
                            <tr key={p.id}>
                              <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">
                                {new Date(p.attemptedAt).toLocaleTimeString("vi-VN")}
                              </td>
                              <td className="py-2 px-3 font-medium whitespace-nowrap">
                                {isQr ? "QR Ví điện tử" : "Thẻ ngân hàng"}
                              </td>
                              <td className="py-2 px-3 text-right font-medium whitespace-nowrap">
                                {new Intl.NumberFormat("vi-VN").format(p.amount)} ₫
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <StatusBadge status={statusLabel} />
                              </td>
                              <td className="py-2 px-3 text-muted-foreground text-[11px]">
                                {p.referenceCode && <span className="font-mono text-slate-700">Mã: {p.referenceCode}</span>}
                                {p.failureReason && (
                                  <span className="text-rose-600 font-medium">
                                    {p.referenceCode ? " • " : ""}{p.failureReason}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>

          <DialogFooter className="shrink-0 border-t border-slate-100 px-6 py-3 gap-2">
            {orderDetail && (orderDetail.status === PosOrderStatus.Draft || orderDetail.status === PosOrderStatus.PendingPayment) && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 border-destructive/30 mr-auto"
                  onClick={async () => {
                    try {
                      await api<SalesOrderView>(`/pos/orders/${orderDetail.id}/cancel`, "POST");
                      toast.success(`Đã hủy đơn hàng ${orderDetail.code}`);
                      setSelectedOrderId(null);
                      table.current?.reloadCurrentPage();
                    } catch (e: any) {
                      toast.error(e.message ?? "Không thể hủy đơn");
                    }
                  }}
                >
                  <Ban className="size-4 mr-1.5" /> Hủy đơn này
                </Button>

                <Button
                  type="button"
                  size="sm"
                  className="bg-[#1657CB] hover:bg-[#1249AF] text-white font-semibold shadow-xs"
                  onClick={() => void navigate({ to: "/pos", search: { orderId: orderDetail.id } })}
                >
                  <ShoppingCart className="size-4 mr-1.5" /> Tiếp tục bán hàng tại POS
                </Button>
              </>
            )}
            {orderDetail?.status === PosOrderStatus.Paid && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPrintMode("invoice");
                    setReceiptOrder(orderDetail);
                  }}
                >
                  <FileText className="size-4 mr-1.5" /> Xem / In hóa đơn
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPrintMode("receipt");
                    setReceiptOrder(orderDetail);
                  }}
                >
                  <Printer className="size-4 mr-1.5" /> Xem / In biên lai
                </Button>
              </>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedOrderId(null)}>
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* In hóa đơn / biên lai */}
      {receiptOrder && (
        <ReceiptDialog
          order={receiptOrder}
          open={!!receiptOrder}
          mode={printMode}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {/* Xác nhận hủy đơn */}
      <ConfirmDialog
        open={!!cancellingOrder}
        onOpenChange={(o) => !o && setCancellingOrder(null)}
        destructive
        title={`Hủy đơn hàng ${cancellingOrder?.code}?`}
        description={`Đơn hàng (${new Intl.NumberFormat("vi-VN").format(cancellingOrder?.totalAmount ?? 0)} ₫) sẽ được chuyển sang trạng thái "Đã hủy".`}
        confirmLabel="Hủy đơn hàng"
        onConfirm={handleCancelOrder}
      />

      {/* Nhật ký thanh toán đơn hàng */}
      <OrderPaymentsDialog
        order={selectedPaymentOrder}
        open={!!selectedPaymentOrder}
        onOpenChange={(open) => !open && setSelectedPaymentOrder(null)}
      />
    </>
  );
}
