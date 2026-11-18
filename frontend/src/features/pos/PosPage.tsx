import { useState } from "react";
import { ShoppingCart, RefreshCw, Store } from "lucide-react";
import { SubHeader } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { usePosOrder } from "./hooks/usePosOrder";
import { PassengerForm } from "./components/PassengerForm";
import { OrderLines } from "./components/OrderLines";
import { PaymentPanel } from "./components/PaymentPanel";
import { ReceiptDialog } from "./components/ReceiptDialog";

export function PosPage() {
  const auth = useAuth();
  const { warehouse } = useWorkspace();
  const activeWarehouseId =
    warehouse !== "all" ? warehouse : (auth.user?.warehouseIds[0] ?? "");

  const pos = usePosOrder();
  const [showReceipt, setShowReceipt] = useState(false);

  const subHeaderActions = pos.order
    ? [
        {
          label: "Tạo giao dịch mới",
          icon: <RefreshCw />,
          variant: "outline" as const,
          disabled: () => pos.loading,
          onClick: pos.resetOrder,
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
    </>
  );
}
