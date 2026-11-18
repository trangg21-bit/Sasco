import { useState } from "react";
import { ShoppingCart, RefreshCw, Store } from "lucide-react";
import { SubHeader, ConfirmDialog } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { usePosOrder } from "./hooks/usePosOrder";
import { PassengerForm } from "./components/PassengerForm";
import { OrderLines } from "./components/OrderLines";
import { PaymentPanel } from "./components/PaymentPanel";
import { ReceiptDialog } from "./components/ReceiptDialog";
import { PosOrderStatus } from "@/lib/admin-api";

export function PosPage() {
  const auth = useAuth();
  const { warehouse } = useWorkspace();
  const activeWarehouseId =
    warehouse !== "all" ? warehouse : (auth.user?.warehouseIds[0] ?? "");

  const pos = usePosOrder();
  const [showReceipt, setShowReceipt] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const handleCreateNewOrder = async () => {
    if (!pos.order) {
      pos.resetOrder();
      return;
    }
    // Nếu đơn đã thanh toán hoặc đã hủy -> reset ngay mở giao dịch mới
    if (pos.order.status === PosOrderStatus.Paid || pos.order.status === PosOrderStatus.Cancelled) {
      pos.resetOrder();
      return;
    }
    // Nếu đơn trống (chưa có sản phẩm nào) -> tự động hủy luôn và reset
    if (pos.order.totalAmount === 0 && (!pos.order.items || pos.order.items.length === 0)) {
      await pos.cancelOrder();
      pos.resetOrder();
      return;
    }
    // Đơn có sản phẩm nhưng chưa thanh toán -> mở popup xác nhận hủy để tạo mới
    setConfirmCancelOpen(true);
  };

  const handleConfirmCancelAndNew = async () => {
    setConfirmCancelOpen(false);
    await pos.cancelOrder();
    pos.resetOrder();
  };

  const subHeaderActions = pos.order
    ? [
        {
          label: "Tạo giao dịch mới",
          icon: <RefreshCw />,
          variant: "outline" as const,
          disabled: () => pos.loading,
          onClick: handleCreateNewOrder,
        },
      ]
    : [];

  return (
    <>
      <SubHeader
        title="Bán hàng miễn thuế"
        description="Tạo đơn, quét sản phẩm và thanh toán cho khách xuất cảnh, quá cảnh."
        icon={<ShoppingCart className="size-5.5 text-white" />}
        actions={subHeaderActions}
      />

      {!activeWarehouseId && (
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive flex items-center gap-2">
          <Store className="size-4 shrink-0" />
          <span>Bạn chưa chọn cửa hàng làm việc. Vui lòng chọn cửa hàng từ thanh công cụ trên cùng để thực hiện bán hàng.</span>
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Cột trái (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <PassengerForm
            order={pos.order}
            warehouseId={activeWarehouseId}
            loading={pos.loading}
            onSubmit={(data) => pos.createOrder(activeWarehouseId, data)}
          />

          {pos.order && (
            <OrderLines
              order={pos.order}
              scanResults={pos.scanResults}
              loading={pos.loading}
              onScan={pos.scanEpcs}
              onRemove={pos.removeScannedItem}
              onEdit={pos.editScannedEpc}
            />
          )}
        </div>

        {/* Cột phải (5 cols) */}
        <div className="lg:col-span-5 sticky top-4 flex flex-col gap-4">
          <PaymentPanel
            order={pos.order}
            loading={pos.loading}
            onStartPayment={pos.startPayment}
            onSimulate={pos.simulatePayment}
            onCancel={pos.cancelOrder}
            onReceiptOpen={() => setShowReceipt(true)}
            onNewOrder={handleCreateNewOrder}
          />
        </div>
      </div>

      {pos.order && (
        <ReceiptDialog
          order={pos.order}
          open={showReceipt}
          onClose={() => setShowReceipt(false)}
        />
      )}

      <ConfirmDialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        destructive
        title={`Hủy đơn ${pos.order?.code} để tạo giao dịch mới?`}
        description={`Đơn hàng này chưa hoàn tất thanh toán (${new Intl.NumberFormat("vi-VN").format(pos.order?.totalAmount ?? 0)} ₫). Tiếp tục sẽ tự động cập nhật đơn này sang trạng thái "Đã hủy" và mở giao dịch mới.`}
        confirmLabel="Hủy đơn & Tạo mới"
        onConfirm={handleConfirmCancelAndNew}
      />
    </>
  );
}
