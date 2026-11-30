import { useState, useEffect, useCallback, useRef } from "react";
import { ShoppingCart, RefreshCw, Store, Video, Radio, Clock, Monitor } from "lucide-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { SubHeader, ConfirmDialog } from "@/components/common";
import { CustomerDisplayCheckoutMode, CustomerDisplayMessageType } from "@/constants/pos.constants";
import { WorkspaceScope } from "@/constants/warehouse.constants";
import { useWorkspace } from "@/components/app/workspace";
import { useDeviceManager } from "@/features/devices";
import {
  createCustomerDisplayChannel,
  openCustomerDisplayWindow,
  publishCustomerDisplaySnapshot,
  type CustomerDisplayChannelMessage,
  type CustomerDisplaySnapshot,
  type CustomerQrSession,
} from "./customer-display-sync";
import { usePosOrder } from "./hooks/usePosOrder";
import { PassengerForm } from "./components/PassengerForm";
import { OrderLines } from "./components/OrderLines";
import { PaymentPanel } from "./components/PaymentPanel";
import { CheckoutDialog } from "./components/CheckoutDialog";
import { PaidOrderSummary } from "./components/PaidOrderSummary";
import { ReceiptDialog } from "./components/ReceiptDialog";
import { CashierCameraPreviewDialog } from "./components/CashierCameraPreviewDialog";
import { DraftOrdersModal } from "./components/DraftOrdersModal";
import { api, ApiRoute, CameraView, PosOrderStatus } from "@/lib/admin-api";
import { cn } from "@/lib/utils";

export function PosPage() {
  const { warehouse, setWarehouse, setLockReason, currentWarehouse } = useWorkspace();
  const activeWarehouseId =
    warehouse !== WorkspaceScope.Unselected ? warehouse : "";

  const navigate = useNavigate({ from: "/pos" });
  const { orderId: urlOrderId } = useSearch({ from: "/pos" });

  const handleOrderIdChange = useCallback(
    (id: string | null) => {
      void navigate({
        search: id ? { orderId: id } : {},
        replace: true,
      });
    },
    [navigate],
  );

  const pos = usePosOrder({ initialOrderId: urlOrderId, onOrderIdChange: handleOrderIdChange });
  const paidOrder = pos.order?.status === PosOrderStatus.Paid ? pos.order : null;
  const orderWarehouseId = paidOrder ? undefined : pos.order?.warehouseId;
  useEffect(() => {
    if (orderWarehouseId && orderWarehouseId !== warehouse) setWarehouse(orderWarehouseId);
  }, [orderWarehouseId, warehouse, setWarehouse]);
  const orderActive = !!pos.order && !paidOrder;
  useEffect(() => {
    setLockReason(orderActive ? "Hãy lưu nháp hoặc kết thúc giao dịch hiện tại trước khi đổi kho/cửa hàng." : "");
    return () => setLockReason("");
  }, [orderActive, setLockReason]);
  const { rfidDesktop, openDeviceManager, subscribeEpcs } = useDeviceManager();
  const [checkoutOrderId, setCheckoutOrderId] = useState<string | null>(null);
  const checkoutOpen = !!pos.order && checkoutOrderId === pos.order.id;
  const canScan = !checkoutOpen && (pos.order?.status === PosOrderStatus.Draft ||
    pos.order?.status === PosOrderStatus.PendingPayment);

  useEffect(() => {
    if (!canScan) return;
    return subscribeEpcs((epcs) => {
      void pos.scanEpcs(epcs);
    });
  }, [canScan, subscribeEpcs, pos.scanEpcs]);
  const [receiptMode, setReceiptMode] = useState<"invoice" | "receipt" | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cashierCamera, setCashierCamera] = useState<CameraView | null>(null);
  const [showCameraPreview, setShowCameraPreview] = useState(false);
  const [draftModalOpen, setDraftModalOpen] = useState(false);
  const [draftCount, setDraftCount] = useState(0);
  const [confirmHoldToSwitchOpen, setConfirmHoldToSwitchOpen] = useState(false);
  const [pendingTargetOrderId, setPendingTargetOrderId] = useState<string | null>(null);
  const [customerDisplayConnected, setCustomerDisplayConnected] = useState(false);
  const [checkoutDisplayState, setCheckoutDisplayState] = useState<{
    mode: CustomerDisplayCheckoutMode;
    qrSession: CustomerQrSession | null;
  }>({ mode: CustomerDisplayCheckoutMode.None, qrSession: null });

  const displayChannelRef = useRef<BroadcastChannel | null>(null);
  const latestSnapshotRef = useRef<CustomerDisplaySnapshot | null>(null);

  const currentSnapshot: CustomerDisplaySnapshot = {
    warehouseId: pos.order?.warehouseId ?? (activeWarehouseId || null),
    warehouseName: pos.order?.warehouseName ?? currentWarehouse?.name ?? null,
    orderId: pos.order?.id ?? null,
    order: pos.order ?? null,
    checkoutMode: checkoutOpen ? checkoutDisplayState.mode : CustomerDisplayCheckoutMode.None,
    qrSession: checkoutOpen ? checkoutDisplayState.qrSession : null,
    updatedAt: Date.now(),
  };
  latestSnapshotRef.current = currentSnapshot;

  useEffect(() => {
    const channel = createCustomerDisplayChannel();
    displayChannelRef.current = channel;
    let expireTimer: number | null = null;
    const markAlive = () => {
      setCustomerDisplayConnected(true);
      if (expireTimer !== null) window.clearTimeout(expireTimer);
      expireTimer = window.setTimeout(() => setCustomerDisplayConnected(false), 12_000);
    };

    const onMessage = (event: MessageEvent<CustomerDisplayChannelMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === CustomerDisplayMessageType.RequestState) {
        markAlive();
        if (latestSnapshotRef.current) {
          publishCustomerDisplaySnapshot(latestSnapshotRef.current, channel);
        }
      } else if (msg.type === CustomerDisplayMessageType.Heartbeat) {
        markAlive();
      } else if (msg.type === CustomerDisplayMessageType.Bye) {
        if (expireTimer !== null) window.clearTimeout(expireTimer);
        setCustomerDisplayConnected(false);
      }
    };

    const publishStandby = () => {
      publishCustomerDisplaySnapshot(
        {
          warehouseId: latestSnapshotRef.current?.warehouseId ?? null,
          warehouseName: latestSnapshotRef.current?.warehouseName ?? null,
          orderId: null,
          order: null,
          checkoutMode: CustomerDisplayCheckoutMode.None,
          qrSession: null,
          updatedAt: Date.now(),
        },
        channel,
      );
    };

    channel?.addEventListener("message", onMessage);
    window.addEventListener("pagehide", publishStandby);
    return () => {
      window.removeEventListener("pagehide", publishStandby);
      if (expireTimer !== null) window.clearTimeout(expireTimer);
      // Reset the 2nd customer screen to its default standby wallpaper when cashier leaves /pos
      publishStandby();
      channel?.removeEventListener("message", onMessage);
      channel?.close();
      displayChannelRef.current = null;
    };
  }, []);

  useEffect(() => {
    publishCustomerDisplaySnapshot(
      {
        warehouseId: pos.order?.warehouseId ?? (activeWarehouseId || null),
        warehouseName: pos.order?.warehouseName ?? currentWarehouse?.name ?? null,
        orderId: pos.order?.id ?? null,
        order: pos.order ?? null,
        checkoutMode: checkoutOpen ? checkoutDisplayState.mode : CustomerDisplayCheckoutMode.None,
        qrSession: checkoutOpen ? checkoutDisplayState.qrSession : null,
        updatedAt: Date.now(),
      },
      displayChannelRef.current,
    );
  }, [
    pos.order,
    activeWarehouseId,
    currentWarehouse?.name,
    checkoutOpen,
    checkoutDisplayState.mode,
    checkoutDisplayState.qrSession,
  ]);

  const handleOpenCustomerDisplay = useCallback(() => {
    if (latestSnapshotRef.current) {
      publishCustomerDisplaySnapshot(latestSnapshotRef.current, displayChannelRef.current);
    }
    openCustomerDisplayWindow();
  }, []);

  const currentOrderId = pos.order?.id;
  const refreshDraftCount = useCallback(() => {
    if (!activeWarehouseId) return;
    api<{ items: { id: string }[]; total: number }>(
      `/pos/orders?status=draft&warehouseId=${activeWarehouseId}&pageSize=50`,
    )
      .then((res) => {
        const items = res.items ?? [];
        const count = currentOrderId
          ? items.filter((o) => o.id !== currentOrderId).length
          : res.total || items.length;
        setDraftCount(count);
      })
      .catch(() => {});
  }, [activeWarehouseId, currentOrderId]);

  useEffect(() => {
    refreshDraftCount();
  }, [refreshDraftCount, pos.order?.id, pos.order?.status]);

  useEffect(() => {
    if (!activeWarehouseId) return;
    api<CameraView[]>(`${ApiRoute.Cameras}?warehouseId=${activeWarehouseId}`)
      .then((cams) => {
        // Ưu tiên camera có locationType là cashier hoặc tên/mã là POS / Quầy thu ngân
        const found =
          cams.find((c) => c.locationType === "cashier") ||
          cams.find(
            (c) =>
              c.code.toUpperCase().includes("POS") ||
              c.name.toLowerCase().includes("thu ngân") ||
              c.locationName?.toLowerCase().includes("thu ngân"),
          );
        setCashierCamera(found ?? null);
      })
      .catch(() => setCashierCamera(null));
  }, [activeWarehouseId]);

  const handleHoldOrder = async () => {
    if (!pos.order) return;
    const success = await pos.holdOrder();
    if (success) {
      refreshDraftCount();
    }
  };

  const handleSelectDraftOrder = async (targetOrderId: string) => {
    if (targetOrderId === pos.order?.id) return;

    // Nếu đơn hiện tại chưa thanh toán và có sản phẩm -> hỏi xác nhận lưu nháp đơn hiện tại rồi chuyển
    const isOrderActive =
      pos.order &&
      (pos.order.status === PosOrderStatus.Draft || pos.order.status === PosOrderStatus.PendingPayment) &&
      (pos.order.totalAmount > 0 || (pos.order.lines && pos.order.lines.length > 0));

    if (isOrderActive) {
      setPendingTargetOrderId(targetOrderId);
      setConfirmHoldToSwitchOpen(true);
      return;
    }

    await pos.loadOrder(targetOrderId);
    refreshDraftCount();
  };

  const handleConfirmHoldAndSwitch = async () => {
    if (!pendingTargetOrderId) return;
    setConfirmHoldToSwitchOpen(false);
    await pos.holdOrder();
    await pos.loadOrder(pendingTargetOrderId);
    setPendingTargetOrderId(null);
    refreshDraftCount();
  };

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
    if (pos.order.totalAmount === 0 && (!pos.order.lines || pos.order.lines.length === 0)) {
      await pos.cancelOrder();
      pos.resetOrder();
      refreshDraftCount();
      return;
    }
    // Đơn có sản phẩm nhưng chưa thanh toán -> mở popup xác nhận hủy để tạo mới
    setConfirmCancelOpen(true);
  };

  const handleConfirmCancelAndNew = async () => {
    setConfirmCancelOpen(false);
    await pos.cancelOrder();
    pos.resetOrder();
    refreshDraftCount();
  };

  const subHeaderActions = pos.order && !paidOrder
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

  const checkout = pos.order && checkoutOpen && (
    <CheckoutDialog
      key={pos.order.id}
      open
      order={pos.order}
      loading={pos.loading}
      onClose={() => {
        setCheckoutOrderId(null);
        setCheckoutDisplayState({ mode: CustomerDisplayCheckoutMode.None, qrSession: null });
      }}
      onStartPayment={pos.startPayment}
      onSimulate={pos.simulatePayment}
      onCheckEpayPayment={pos.checkEpayPayment}
      onDisplayStateChange={setCheckoutDisplayState}
      onOpenCustomerDisplay={handleOpenCustomerDisplay}
      customerDisplayConnected={customerDisplayConnected}
    />
  );

  const workspace = paidOrder ? (
    <>
      <PaidOrderSummary order={paidOrder} onDocument={setReceiptMode} onNewOrder={handleCreateNewOrder} />
      {receiptMode && (
        <ReceiptDialog order={paidOrder} open mode={receiptMode} onClose={() => setReceiptMode(null)} />
      )}
    </>
  ) : (
    <>
      <SubHeader
        title="Bán hàng miễn thuế"
        description="Tạo đơn, quét sản phẩm và thanh toán cho khách xuất cảnh, quá cảnh."
        icon={<ShoppingCart className="size-5.5 text-white" />}
        actions={subHeaderActions}
      >
        <button
          type="button"
          onClick={() => setDraftModalOpen(true)}
          className={cn(
            "h-10 flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium shadow-xs transition-colors cursor-pointer hover:border-amber-400 active:scale-95",
            draftCount > 0
              ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              : "border-slate-200 bg-white/95 text-slate-600 hover:bg-slate-50",
          )}
          title="Xem danh sách đơn hàng đang lưu nháp"
        >
          <Clock className={cn("size-3.5", draftCount > 0 ? "text-amber-600" : "text-slate-400")} />
          <span>Đơn lưu nháp</span>
          {draftCount > 0 && (
            <span className="rounded-full bg-amber-600 text-white px-1.5 py-0.5 text-[10px] font-bold leading-none">
              {draftCount}
            </span>
          )}
        </button>

        {pos.order && (
          <button
            type="button"
            onClick={handleOpenCustomerDisplay}
            className={cn(
              "h-10 flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium shadow-xs transition-colors cursor-pointer hover:border-blue-400 active:scale-95",
              customerDisplayConnected
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-blue-200 bg-blue-50/70 text-[#1657CB] hover:bg-blue-100/70",
            )}
            title="Mở màn hình hiển thị đơn hàng & mã QR cho khách hàng"
          >
            <Monitor className={cn("size-3.5", customerDisplayConnected ? "text-emerald-600" : "text-[#1657CB]")} />
            <span>{customerDisplayConnected ? "Màn hình khách: Đang bật" : "Màn hình khách hàng"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => openDeviceManager("rfid-desktop")}
          className={cn(
            "h-10 flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium shadow-xs transition-colors cursor-pointer hover:border-blue-400 active:scale-95",
            rfidDesktop.connected
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              : "border-slate-200 bg-white/95 text-slate-600 hover:bg-slate-50",
          )}
          title="Nhấp để mở Quản lý thiết bị ngoại vi"
        >
          <Radio
            className={cn(
              "size-3.5",
              rfidDesktop.connected
                ? "text-emerald-600 animate-pulse"
                : "text-slate-400",
            )}
          />
          <span>{rfidDesktop.connected ? "RFID: Đã kết nối" : "RFID: Chưa kết nối"}</span>
        </button>
        {cashierCamera && (
          <button
            type="button"
            onClick={() => setShowCameraPreview(true)}
            className="h-10 group flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 hover:bg-slate-50 px-3 text-xs shadow-xs transition-all cursor-pointer hover:border-blue-400 active:scale-95"
            title="Nhấp để xem luồng trực tiếp từ Camera quầy thu ngân"
          >
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-rose-500" />
            </span>
            <div className="flex items-center gap-1.5 font-medium text-slate-700">
              <Video className="size-3.5 text-slate-500 group-hover:text-blue-600 transition-colors" />
              <span className="font-bold text-rose-600 tracking-tight">REC</span>
              <span className="text-slate-300">|</span>
              <span>Camera quầy thu ngân</span>
            </div>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 border border-slate-200 group-hover:bg-blue-50 group-hover:text-blue-700 group-hover:border-blue-200 transition-colors">
              {cashierCamera.code}
            </span>
          </button>
        )}
      </SubHeader>

      {!activeWarehouseId && (
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive flex items-center gap-2">
          <Store className="size-4 shrink-0" />
          <span>Bạn chưa chọn cửa hàng làm việc. Vui lòng chọn cửa hàng từ thanh công cụ trên cùng để thực hiện bán hàng.</span>
        </div>
      )}

      {/* Trạng thái chờ giao dịch: form nhập khách */}
      {!pos.order && (
        <PassengerForm
          order={null}
          warehouseId={activeWarehouseId}
          loading={pos.loading}
          onSubmit={(data) => pos.createOrder(activeWarehouseId, data)}
        />
      )}

      {/* Trạng thái có giao dịch: layout 2 cột */}
      {pos.order && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[350px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
          {/* Cột trái: Thông tin khách hàng */}
          <div className="min-w-0">
            <PassengerForm
              order={pos.order}
              warehouseId={activeWarehouseId}
              loading={pos.loading}
              onSubmit={(data) => pos.createOrder(activeWarehouseId, data)}
            />
          </div>

          {/* Cột phải: Danh sách sản phẩm + Thanh toán gộp chung thành 1 Card duy nhất */}
          <div className="min-w-0">
            <OrderLines
              order={pos.order}
              scanResults={pos.scanResults}
              loading={pos.loading}
              onScan={pos.scanEpcs}
              onRemove={pos.removeScannedItem}
              onEdit={pos.editScannedEpc}
              reader={rfidDesktop}
              footer={
                <PaymentPanel
                  order={pos.order}
                  loading={pos.loading}
                  embedded
                  onCheckout={() => setCheckoutOrderId(currentOrderId ?? null)}
                  onCancel={pos.cancelOrder}
                  onHold={handleHoldOrder}
                  onNewOrder={handleCreateNewOrder}
                />
              }
            />
          </div>
        </div>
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

      <CashierCameraPreviewDialog
        open={showCameraPreview}
        onClose={() => setShowCameraPreview(false)}
        camera={cashierCamera}
      />

      <DraftOrdersModal
        open={draftModalOpen}
        onClose={() => setDraftModalOpen(false)}
        warehouseId={activeWarehouseId}
        currentOrderId={pos.order?.id}
        onSelectOrder={handleSelectDraftOrder}
        onDraftCountChange={setDraftCount}
      />

      <ConfirmDialog
        open={confirmHoldToSwitchOpen}
        onOpenChange={(v) => {
          if (!v) {
            setConfirmHoldToSwitchOpen(false);
            setPendingTargetOrderId(null);
          }
        }}
        title="Lưu nháp đơn hiện tại để tiếp tục đơn đã chọn?"
        description={`Đơn hàng hiện tại (${pos.order?.code}) chưa hoàn tất thanh toán. Đơn sẽ được tự động lưu nháp để bạn có thể tiếp tục xử lý bất cứ lúc nào.`}
        confirmLabel="Lưu nháp & Chuyển đơn"
        onConfirm={handleConfirmHoldAndSwitch}
      />
    </>
  );

  return <>{workspace}{checkout}</>;
}
