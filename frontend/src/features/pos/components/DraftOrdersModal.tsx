import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Clock,
  Search,
  RefreshCw,
  User,
  Plane,
  Trash2,
  ArrowRight,
  ShoppingBag,
  AlertCircle,
  X,
  CreditCard,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/common";
import { api } from "@/lib/admin-api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const formatMoney = (val: number) =>
  new Intl.NumberFormat("vi-VN").format(val) + " ₫";

export interface DraftOrderListItem {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  cashierId: string;
  cashierName: string;
  status: string;
  currency: string;
  totalAmount: number;
  passengerName: string | null;
  passportNumber: string | null;
  passengerType: string | null;
  flightNumber: string | null;
  flightDestination: string | null;
  createdAt: string;
  updatedAt: string;
  lineCount: number;
  itemCount: number;
}

interface DraftOrdersModalProps {
  open: boolean;
  onClose: () => void;
  warehouseId: string;
  currentOrderId?: string | null | undefined;
  onSelectOrder: (orderId: string) => void;
  onDraftCountChange?: ((count: number) => void) | undefined;
}

function formatRelativeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Vừa xong";
    if (diffMins < 60) return `${diffMins} phút trước`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    return d.toLocaleDateString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

export function DraftOrdersModal({
  open,
  onClose,
  warehouseId,
  currentOrderId,
  onSelectOrder,
  onDraftCountChange,
}: DraftOrdersModalProps) {
  const [orders, setOrders] = useState<DraftOrderListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [orderToCancel, setOrderToCancel] = useState<DraftOrderListItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchDraftOrders = useCallback(async () => {
    if (!warehouseId) return;
    setLoading(true);
    try {
      const res = await api<{ items: DraftOrderListItem[]; total: number }>(
        `/pos/orders?status=draft&warehouseId=${warehouseId}&pageSize=50&sorting=updatedAt:desc`,
      );
      const allItems = res.items || [];
      const items = currentOrderId ? allItems.filter((o) => o.id !== currentOrderId) : allItems;
      setOrders(items);
      onDraftCountChange?.(items.length);
    } catch {
      toast.error("Không thể tải danh sách đơn lưu nháp");
    } finally {
      setLoading(false);
    }
  }, [warehouseId, currentOrderId, onDraftCountChange]);

  useEffect(() => {
    if (open) {
      void fetchDraftOrders();
    }
  }, [open, fetchDraftOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      return (
        o.code.toLowerCase().includes(q) ||
        (o.passengerName && o.passengerName.toLowerCase().includes(q)) ||
        (o.passportNumber && o.passportNumber.toLowerCase().includes(q)) ||
        (o.flightNumber && o.flightNumber.toLowerCase().includes(q)) ||
        (o.flightDestination && o.flightDestination.toLowerCase().includes(q))
      );
    });
  }, [orders, search]);

  const handleConfirmCancel = async () => {
    if (!orderToCancel) return;
    setCancelling(true);
    try {
      await api(`/pos/orders/${orderToCancel.id}/cancel`, "POST");
      toast.success(`Đã hủy đơn lưu nháp ${orderToCancel.code}`);
      setOrderToCancel(null);
      void fetchDraftOrders();
    } catch (e: any) {
      toast.error(e.message ?? "Không thể hủy đơn hàng");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden sm:rounded-2xl border-slate-200">
          <DialogHeader className="px-6 pt-5 pb-3 border-b border-slate-100 flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
                  <Clock className="size-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <span>Đơn hàng đang lưu nháp</span>
                    <span className="rounded-full bg-amber-500 text-white text-[11px] font-semibold px-2 py-0.5">
                      {orders.length}
                    </span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 mt-0.5">
                    Khách tạm rời quầy mua thêm đồ. Bấm "Tiếp tục" khi khách mang sản phẩm quay lại.
                  </DialogDescription>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-slate-500 hover:text-slate-800"
                onClick={fetchDraftOrders}
                disabled={loading}
                title="Làm mới danh sách"
              >
                <RefreshCw className={cn("size-4", loading && "animate-spin")} />
              </Button>
            </div>

            {/* Ô tìm kiếm */}
            <div className="relative mt-3">
              <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
              <Input
                placeholder="Tìm theo mã đơn, tên khách, hộ chiếu, chuyến bay..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl bg-slate-50/70 border-slate-200 focus:bg-white"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </DialogHeader>

          {/* Danh sách đơn */}
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
            {loading && orders.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                <RefreshCw className="size-6 animate-spin text-amber-600" />
                <span className="text-xs">Đang tải danh sách đơn lưu nháp...</span>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center justify-center text-slate-400 gap-3">
                <div className="p-3.5 rounded-full bg-slate-100 text-slate-400">
                  <ShoppingBag className="size-7" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-700">
                    {search ? "Không tìm thấy đơn nháp phù hợp" : "Không có đơn hàng nào đang lưu nháp"}
                  </p>
                  <p className="text-xs text-slate-400 max-w-sm">
                    {search
                      ? "Hãy thử tìm với từ khóa khác như tên khách hoặc mã đơn hàng."
                      : "Khi khách hàng cần chạy ra mua thêm sản phẩm, thu ngân bấm 'Lưu nháp đơn' để tiếp tục phục vụ người tiếp theo."}
                  </p>
                </div>
              </div>
            ) : (
              filteredOrders.map((item) => {
                const isCurrent = currentOrderId === item.id;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-xl border p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                      isCurrent
                        ? "border-blue-400 bg-blue-50/50 ring-2 ring-blue-100"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs",
                    )}
                  >
                    {/* Cột trái: Thông tin đơn & khách */}
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-900">{item.code}</span>
                        <span className="rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold px-1.5 py-0.5">
                          Lưu nháp
                        </span>
                        {isCurrent && (
                          <span className="rounded-md bg-blue-500 text-white text-[10px] font-semibold px-1.5 py-0.5">
                            Đang mở trên quầy
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Clock className="size-3" />
                          {formatRelativeTime(item.updatedAt || item.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-700 flex-wrap">
                        <div className="flex items-center gap-1 font-semibold text-slate-900">
                          <User className="size-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[200px]">{item.passengerName || "Chưa có tên khách"}</span>
                        </div>
                        {item.passportNumber && (
                          <span className="text-slate-500 font-mono text-[11px]">
                            HC: <strong>{item.passportNumber}</strong>
                          </span>
                        )}
                        {item.flightNumber && (
                          <span className="text-slate-500 text-[11px] flex items-center gap-1">
                            <Plane className="size-3 text-slate-400" />
                            <span>{item.flightNumber}</span>
                            {item.flightDestination && <span>({item.flightDestination})</span>}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 flex items-center gap-3 pt-0.5">
                        <span>
                          Số lượng: <strong className="text-slate-800">{item.itemCount ?? 0} món</strong> ({item.lineCount ?? 0} SKU)
                        </span>
                        <span>·</span>
                        <span>
                          Thu ngân: <span className="text-slate-700 font-medium">{item.cashierName}</span>
                        </span>
                      </div>
                    </div>

                    {/* Cột phải: Tiền & Nút thao tác */}
                    <div className="flex items-center sm:flex-col sm:items-end justify-between gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      <div className="text-left sm:text-right">
                        <span className="text-[11px] text-slate-500 block">Tổng tiền tạm tính</span>
                        <span className="text-base font-bold text-[#1657CB] font-mono leading-tight">
                          {formatMoney(item.totalAmount)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 text-xs"
                          title="Hủy đơn lưu nháp này"
                          onClick={() => setOrderToCancel(item)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          className="h-8 px-3.5 bg-[#1657CB] hover:bg-[#1249AF] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-xs"
                          disabled={isCurrent}
                          onClick={() => {
                            onSelectOrder(item.id);
                            onClose();
                          }}
                        >
                          <span>{isCurrent ? "Đang xử lý" : "Tiếp tục đơn"}</span>
                          {!isCurrent && <ArrowRight className="size-3.5" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Xác nhận hủy đơn lưu nháp */}
      <ConfirmDialog
        open={Boolean(orderToCancel)}
        onOpenChange={(v) => !v && setOrderToCancel(null)}
        destructive
        title="Hủy đơn lưu nháp"
        description={`Bạn có chắc muốn hủy đơn hàng ${orderToCancel?.code}? Toàn bộ sản phẩm trong đơn sẽ được hoàn trả về trạng thái sẵn sàng bán.`}
        confirmLabel="Xác nhận hủy"
        onConfirm={handleConfirmCancel}
      />
    </>
  );
}
