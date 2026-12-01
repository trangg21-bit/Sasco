import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  XCircle,
} from "lucide-react";
import QRCode from "qrcode";
import sascoLogo from "@/assets/sasco-logo.png";
import posCustomerStandbyBg from "@/assets/pos-customer-standby.jpg";
import { Button } from "@/components/ui/button";
import { DeveloperLogos } from "@/components/app/DeveloperLogos";
import { useWorkspace } from "@/components/app/workspace";
import {
  CustomerDisplayCheckoutMode,
  CustomerDisplayLanguage,
  CustomerDisplayMessageType,
  CustomerDisplayStage,
  EpayProviderStatus,
} from "@/constants/pos.constants";
import { RealtimeTopic } from "@/constants/realtime.constants";
import { WorkspaceScope } from "@/constants/warehouse.constants";
import { useWarehouseRealtime } from "@/hooks/use-warehouse-realtime";
import { api, PosOrderStatus, type SalesOrderView } from "@/lib/admin-api";
import { fmtVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  createCustomerDisplayChannel,
  formatProviderDisplayInfo,
  postCustomerDisplaySignal,
  readCustomerDisplaySnapshot,
  resolveCustomerDisplayState,
  type CustomerDisplayChannelMessage,
  type CustomerDisplaySnapshot,
  type CustomerQrSession,
} from "./customer-display-sync";
import {
  CounterTakeawayIllustration,
  CustomerOrderSummaryCard,
  CustomerPassengerInfoCard,
  PaymentProviderResultCard,
  QrScanIllustration,
} from "./components/CustomerDisplayVisuals";

interface PosCustomerDisplayPageProps {
  orderId?: string | undefined;
}

const PROCESSING_BRIDGE_MS = 1_200;
const HEARTBEAT_INTERVAL_MS = 4_000;
const CASHIER_STALE_MS = 8_000;

export function PosCustomerDisplayPage({ orderId: urlOrderId }: PosCustomerDisplayPageProps) {
  const { warehouse, currentWarehouse } = useWorkspace();
  const activeWarehouseId = warehouse !== WorkspaceScope.Unselected ? warehouse : undefined;

  const [lang, setLang] = useState<CustomerDisplayLanguage>(CustomerDisplayLanguage.Vi);
  const isEn = lang === CustomerDisplayLanguage.En;
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [snapshot, setSnapshot] = useState<CustomerDisplaySnapshot | null>(() => {
    const stored = readCustomerDisplaySnapshot();
    if (!stored) return null;
    if (urlOrderId && stored.orderId !== urlOrderId) return null;
    return stored;
  });
  const [liveCashierControlled, setLiveCashierControlled] = useState(() => !urlOrderId);
  const [serverOrder, setServerOrder] = useState<SalesOrderView | null>(null);
  const [dismissedPaidOrderId, setDismissedPaidOrderId] = useState<string | null>(null);
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [processingBridgeOrderId, setProcessingBridgeOrderId] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());

  const lastCashierSyncRef = useRef<number>(0);
  const seenQrAttemptOrderRef = useRef<string | null>(null);
  const previousStageRef = useRef<CustomerDisplayStage>(CustomerDisplayStage.Welcome);

  // Live clock for Welcome & header
  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore browser fullscreen denial
    }
  };

  // Load explicit URL orderId on mount
  const fetchOrder = useCallback(async (id: string) => {
    try {
      const data = await api<SalesOrderView>(`/pos/orders/${id}`);
      setServerOrder((current) => {
        if (
          current?.id === data.id &&
          current.status === PosOrderStatus.Paid &&
          data.status !== PosOrderStatus.Paid
        ) {
          return current;
        }
        return data;
      });
    } catch {
      // ignore transient errors on display screen
    }
  }, []);

  useEffect(() => {
    if (!urlOrderId) return;
    void fetchOrder(urlOrderId);
  }, [urlOrderId, fetchOrder]);

  // Cross-tab BroadcastChannel + localStorage synchronization
  useEffect(() => {
    const channel = createCustomerDisplayChannel();
    const applySnapshot = (next: CustomerDisplaySnapshot) => {
      lastCashierSyncRef.current = Date.now();
      setLiveCashierControlled(true);
      setSnapshot(next);
      if (next.order) {
        const incomingOrder = next.order;
        setServerOrder((current) => {
          if (
            current?.id === incomingOrder.id &&
            current.status === PosOrderStatus.Paid &&
            incomingOrder.status !== PosOrderStatus.Paid
          ) {
            return current;
          }
          return incomingOrder;
        });
      } else {
        setServerOrder(null);
      }
    };

    const onChannelMessage = (event: MessageEvent<CustomerDisplayChannelMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === CustomerDisplayMessageType.Snapshot && msg.payload) {
        applySnapshot(msg.payload);
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || !event.newValue) return;
      if (event.key !== "sasco:pos:customer-display-state") return;
      try {
        const parsed = JSON.parse(event.newValue) as CustomerDisplaySnapshot;
        if (parsed && typeof parsed.updatedAt === "number") applySnapshot(parsed);
      } catch {
        // ignore
      }
    };

    channel?.addEventListener("message", onChannelMessage);
    window.addEventListener("storage", onStorage);

    postCustomerDisplaySignal(CustomerDisplayMessageType.RequestState, channel);
    postCustomerDisplaySignal(CustomerDisplayMessageType.Heartbeat, channel);

    const hbTimer = window.setInterval(() => {
      postCustomerDisplaySignal(CustomerDisplayMessageType.Heartbeat, channel);
    }, HEARTBEAT_INTERVAL_MS);

    const onBeforeUnload = () => {
      postCustomerDisplaySignal(CustomerDisplayMessageType.Bye, channel);
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      window.clearInterval(hbTimer);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("storage", onStorage);
      postCustomerDisplaySignal(CustomerDisplayMessageType.Bye, channel);
      channel?.removeEventListener("message", onChannelMessage);
      channel?.close();
    };
  }, [urlOrderId]);

  const activeOrder: SalesOrderView | null = useMemo(() => {
    if (urlOrderId && !liveCashierControlled) {
      if (serverOrder?.id === urlOrderId) return serverOrder;
      if (snapshot?.order?.id === urlOrderId) return snapshot.order;
      return null;
    }
    if (snapshot && snapshot.orderId === null) {
      return null;
    }
    if (serverOrder && snapshot?.order) {
      if (serverOrder.id !== snapshot.order.id) return snapshot.order;
      // Prefer whichever copy is fresher / paid
      if (serverOrder.status === PosOrderStatus.Paid) return serverOrder;
      if (snapshot.order.status === PosOrderStatus.Paid) return snapshot.order;
      const serverTs = new Date(serverOrder.updatedAt).getTime();
      const snapTs = new Date(snapshot.order.updatedAt).getTime();
      return serverTs >= snapTs ? serverOrder : snapshot.order;
    }
    return snapshot?.order ?? serverOrder ?? null;
  }, [urlOrderId, liveCashierControlled, serverOrder, snapshot]);

  // Reset local Paid dismissal when cashier switches to another order or resets
  useEffect(() => {
    if (!activeOrder || activeOrder.id !== dismissedPaidOrderId) {
      if (!activeOrder && dismissedPaidOrderId) setDismissedPaidOrderId(null);
    }
  }, [activeOrder, dismissedPaidOrderId]);

  const checkoutMode: CustomerDisplayCheckoutMode =
    snapshot && activeOrder && snapshot.orderId === activeOrder.id
      ? snapshot.checkoutMode
      : CustomerDisplayCheckoutMode.None;

  const qrSession: CustomerQrSession | null =
    snapshot && activeOrder && snapshot.orderId === activeOrder.id ? snapshot.qrSession : null;

  const resolved = useMemo(
    () => resolveCustomerDisplayState(activeOrder, checkoutMode, qrSession),
    [activeOrder, checkoutMode, qrSession],
  );

  // If Customer Display saw QR waiting and payment suddenly settled (without passing through status 3/5),
  // hold a smooth 1.2s "Đang xử lý..." visual beat (Image 3) before showing Image 4!
  useEffect(() => {
    const orderId = activeOrder?.id ?? null;
    if (
      resolved.stage === CustomerDisplayStage.QrWaiting ||
      resolved.stage === CustomerDisplayStage.QrProcessing
    ) {
      seenQrAttemptOrderRef.current = orderId;
    }

    if (
      resolved.stage === CustomerDisplayStage.Paid &&
      orderId &&
      seenQrAttemptOrderRef.current === orderId &&
      previousStageRef.current === CustomerDisplayStage.QrWaiting
    ) {
      seenQrAttemptOrderRef.current = null;
      setProcessingBridgeOrderId(orderId);
      const timer = window.setTimeout(() => {
        setProcessingBridgeOrderId((curr) => (curr === orderId ? null : curr));
      }, PROCESSING_BRIDGE_MS);
      previousStageRef.current = resolved.stage;
      return () => window.clearTimeout(timer);
    }

    previousStageRef.current = resolved.stage;
    return undefined;
  }, [resolved.stage, activeOrder?.id]);

  const effectiveStage: CustomerDisplayStage = useMemo(() => {
    if (
      activeOrder &&
      dismissedPaidOrderId === activeOrder.id &&
      resolved.stage === CustomerDisplayStage.Paid
    ) {
      return CustomerDisplayStage.Welcome;
    }
    if (
      activeOrder &&
      processingBridgeOrderId === activeOrder.id &&
      resolved.stage === CustomerDisplayStage.Paid
    ) {
      return CustomerDisplayStage.QrProcessing;
    }
    return resolved.stage;
  }, [activeOrder, dismissedPaidOrderId, processingBridgeOrderId, resolved.stage]);

  // Realtime WebSocket subscription for backend-pushed updates (EPAY IPN, scans, status changes)
  const watchedWarehouseId = activeOrder?.warehouseId ?? snapshot?.warehouseId ?? activeWarehouseId;
  const fallbackOrderId = liveCashierControlled ? undefined : urlOrderId;
  const refreshActiveOrder = useCallback(() => {
    const targetId = fallbackOrderId ?? activeOrder?.id ?? snapshot?.orderId;
    if (targetId) void fetchOrder(targetId);
  }, [fallbackOrderId, activeOrder?.id, snapshot?.orderId, fetchOrder]);

  useWarehouseRealtime(
    [watchedWarehouseId],
    [RealtimeTopic.Pos],
    (event) => {
      const targetId = fallbackOrderId ?? activeOrder?.id ?? snapshot?.orderId;
      if (targetId && event.resourceId === targetId) {
        void fetchOrder(targetId);
      } else if (!targetId && !snapshot && event.resourceId) {
        // Standalone tablet without local cashier BroadcastChannel can follow new store activity
        void fetchOrder(event.resourceId);
      }
    },
    refreshActiveOrder,
  );

  // Fallback EPAY status polling when standalone (e.g. separate device or cashier modal closed)
  const activeQrAttemptId = resolved.qrPayload?.attemptId;
  const activeOrderId = activeOrder?.id;
  useEffect(() => {
    if (
      !activeOrderId ||
      !activeQrAttemptId ||
      (effectiveStage !== CustomerDisplayStage.QrWaiting &&
        effectiveStage !== CustomerDisplayStage.QrProcessing)
    ) {
      return;
    }

    const pollInterval = effectiveStage === CustomerDisplayStage.QrProcessing ? 2_500 : 4_500;

    const timer = window.setInterval(() => {
      // Skip duplicate EPAY poll if local cashier window just synced recently
      if (
        Date.now() - lastCashierSyncRef.current < CASHIER_STALE_MS &&
        snapshot?.checkoutMode === CustomerDisplayCheckoutMode.Qr
      ) {
        return;
      }
      void api<SalesOrderView>(`/pos/orders/${activeOrderId}/payments/${activeQrAttemptId}/status`)
        .then((updated) => setServerOrder(updated))
        .catch(() => {});
    }, pollInterval);

    return () => window.clearInterval(timer);
  }, [activeOrderId, activeQrAttemptId, effectiveStage, snapshot?.checkoutMode]);

  // Generate QR image whenever qrData changes
  const qrData = resolved.qrPayload?.qrData;
  const paymentUrl = resolved.qrPayload?.paymentUrl;
  const qrExpiresAt = resolved.qrPayload?.expiresAt;

  useEffect(() => {
    if (!qrData || qrData.startsWith("data:image/")) {
      setQrImage(qrData?.startsWith("data:image/") ? qrData : null);
      return;
    }
    let active = true;
    QRCode.toDataURL(qrData, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrImage(url);
      })
      .catch(() => {
        if (active) setQrImage(null);
      });
    return () => {
      active = false;
    };
  }, [qrData]);

  // QR expiration countdown
  useEffect(() => {
    if (!qrExpiresAt || effectiveStage !== CustomerDisplayStage.QrWaiting) {
      setSecondsLeft(0);
      return;
    }
    const update = () =>
      setSecondsLeft(
        Math.max(0, Math.floor((new Date(qrExpiresAt).getTime() - Date.now()) / 1000)),
      );
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [qrExpiresAt, effectiveStage]);

  const timerText = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60,
  ).padStart(2, "0")}`;
  const isQrExpired =
    Boolean(qrExpiresAt) && secondsLeft === 0 && effectiveStage === CustomerDisplayStage.QrWaiting;

  const storeName =
    activeOrder?.warehouseName ||
    snapshot?.warehouseName ||
    currentWarehouse?.name ||
    "SASCO Duty Free";

  const stageTitle = useMemo(() => {
    switch (effectiveStage) {
      case CustomerDisplayStage.QrWaiting:
        return isEn ? "Scan QR Code" : "Quét mã QR";
      case CustomerDisplayStage.QrProcessing:
        return isEn ? "Processing Payment" : "Đang xử lý thanh toán";
      case CustomerDisplayStage.Paid:
        return isEn ? "Payment Complete" : "Thanh Toán Hoàn Tất";
      case CustomerDisplayStage.CardWaiting:
        return isEn ? "Card Payment" : "Thanh toán thẻ";
      case CustomerDisplayStage.Failed:
        return isEn ? "Payment Unsuccessful" : "Thanh toán chưa hoàn tất";
      case CustomerDisplayStage.Cancelled:
        return isEn ? "Order Cancelled" : "Giao dịch đã hủy";
      case CustomerDisplayStage.Order:
      case CustomerDisplayStage.SelectMethod:
        return isEn ? "Order Summary" : "Theo dõi đơn hàng";
      default:
        return isEn ? "Welcome" : "Kính chào Quý khách";
    }
  }, [effectiveStage, isEn]);

  const providerInfo = useMemo(
    () => formatProviderDisplayInfo(resolved.activeAttempt, lang, activeOrder?.paidAt ?? null),
    [resolved.activeAttempt, lang, activeOrder?.paidAt],
  );

  const timeFormatted = nowClock.toLocaleTimeString(isEn ? "en-GB" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateFormatted = nowClock.toLocaleDateString(isEn ? "en-GB" : "vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const displayOrder =
    activeOrder && effectiveStage !== CustomerDisplayStage.Welcome ? activeOrder : null;
  const isStandby = effectiveStage === CustomerDisplayStage.Welcome;

  return (
    <div
      className={cn(
        "relative flex h-dvh overflow-hidden flex-col select-none",
        isStandby ? "bg-[#091d42] text-white" : "bg-[#eef4fb] text-slate-900",
      )}
    >
      {isStandby && (
        <>
          <img
            src={posCustomerStandbyBg}
            alt=""
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#071836]/85 via-[#0b234f]/45 to-transparent"
          />
        </>
      )}

      {/* ── Top Customer Header ── */}
      <header
        className={cn(
          "sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-6 backdrop-blur-md transition-colors",
          isStandby
            ? "border-white/15 bg-[#081a3b]/45 text-white"
            : "border-slate-200/80 bg-white/95 text-slate-900 shadow-2xs",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={sascoLogo}
            alt="SASCO"
            className={cn(
              "h-6 sm:h-7 w-auto shrink-0 object-contain",
              isStandby && "brightness-0 invert",
            )}
          />
          <div className={cn("h-5 w-px shrink-0", isStandby ? "bg-white/25" : "bg-slate-200")} />
          <div className="min-w-0 flex items-center gap-2.5">
            <h1
              className={cn(
                "truncate text-base sm:text-lg font-extrabold tracking-tight",
                isStandby ? "text-white" : "text-[#102855]",
              )}
            >
              {stageTitle}
            </h1>
            <span
              className={cn(
                "hidden md:inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                isStandby
                  ? "border-white/20 bg-white/10 text-sky-100"
                  : "border-slate-200 bg-slate-50 text-slate-600",
              )}
            >
              {storeName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {displayOrder && (
            <span className="hidden sm:inline-flex items-center rounded-lg border border-blue-100 bg-blue-50/70 px-2.5 py-1 font-mono text-xs font-semibold text-[#1657CB]">
              {displayOrder.code}
            </span>
          )}

          {effectiveStage === CustomerDisplayStage.QrWaiting && qrExpiresAt && (
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold",
                isQrExpired
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : secondsLeft <= 60
                    ? "border-amber-200 bg-amber-50 text-amber-800 animate-pulse"
                    : "border-blue-200 bg-blue-50 text-[#1657CB]",
              )}
            >
              <Clock className="size-3.5" />
              <span>{isQrExpired ? (isEn ? "Expired" : "Hết hạn") : timerText}</span>
            </div>
          )}

          {/* Language switcher (matching airport counter tablet LANGUAGES toggle) */}
          <div
            role="group"
            aria-label="Language"
            className={cn(
              "flex items-center rounded-full border p-0.5 text-xs font-semibold",
              isStandby ? "border-white/20 bg-white/10" : "border-slate-200 bg-slate-100",
            )}
          >
            <button
              type="button"
              onClick={() => setLang(CustomerDisplayLanguage.Vi)}
              className={cn(
                "flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors cursor-pointer",
                lang === CustomerDisplayLanguage.Vi
                  ? isStandby
                    ? "bg-white text-[#102855] shadow-2xs"
                    : "bg-white text-[#1657CB] shadow-2xs"
                  : isStandby
                    ? "text-sky-100 hover:text-white"
                    : "text-slate-600 hover:text-slate-900",
              )}
            >
              <Globe className="size-3" />
              <span>VI</span>
            </button>
            <button
              type="button"
              onClick={() => setLang(CustomerDisplayLanguage.En)}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors cursor-pointer",
                lang === CustomerDisplayLanguage.En
                  ? isStandby
                    ? "bg-white text-[#102855] shadow-2xs"
                    : "bg-white text-[#1657CB] shadow-2xs"
                  : isStandby
                    ? "text-sky-100 hover:text-white"
                    : "text-slate-600 hover:text-slate-900",
              )}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            className={cn(
              "grid size-9 place-items-center rounded-full border transition-colors cursor-pointer",
              isStandby
                ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800",
            )}
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        </div>
      </header>

      {/* ── Main Content Body ── */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 min-h-0 flex-col overflow-y-auto md:overflow-hidden p-3 sm:p-4 lg:p-5">
        {/* STATE 0: STANDBY WALLPAPER */}
        {effectiveStage === CustomerDisplayStage.Welcome && (
          <div className="my-auto flex flex-col justify-between gap-4 sm:gap-6 px-2 sm:px-6 py-2 sm:py-4 max-w-2xl">
            <div className="space-y-3 sm:space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-sky-100 backdrop-blur-md">
                <ShieldCheck className="size-4 text-emerald-300" />
                <span>{storeName}</span>
                <span className="text-white/40">·</span>
                <span className="text-amber-200">Duty Free 0% VAT</span>
              </span>
              <h2 className="text-[clamp(1.65rem,4.4dvh,3rem)] font-black leading-[1.12] tracking-tight text-white drop-shadow-sm">
                {isEn
                  ? "Welcome to SASCO Duty Free"
                  : "Kính chào Quý khách đến với SASCO Duty Free"}
              </h2>
              <p className="max-w-xl text-[clamp(0.875rem,1.9dvh,1.125rem)] text-sky-100/90 leading-relaxed">
                {isEn
                  ? "Please present your passport and boarding pass. Your order items, flight details, and QR payment code will appear here."
                  : "Quý khách vui lòng xuất trình hộ chiếu & thẻ lên máy bay. Thông tin đơn hàng và mã QR thanh toán sẽ hiển thị tại màn hình này."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-5 pt-1">
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 sm:px-5 sm:py-3 backdrop-blur-md">
                <p className="text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
                  {timeFormatted}
                </p>
                <p className="text-xs text-sky-100/80 capitalize">{dateFormatted}</p>
              </div>
              <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-4 py-2 text-xs font-semibold text-emerald-100 backdrop-blur-md">
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
                </span>
                {isEn ? "Counter Ready" : "Quầy thu ngân sẵn sàng"}
              </div>
            </div>
          </div>
        )}

        {/* STATE 1: ORDER TRACKING & PASSENGER VERIFICATION */}
        {displayOrder &&
          (effectiveStage === CustomerDisplayStage.Order ||
            effectiveStage === CustomerDisplayStage.SelectMethod) && (
            <div className="grid flex-1 min-h-0 gap-3 sm:gap-4 lg:gap-5 md:grid-cols-[1.2fr_0.8fr] items-stretch">
              <CustomerOrderSummaryCard order={displayOrder} lang={lang} />
              <CustomerPassengerInfoCard
                order={displayOrder}
                lang={lang}
                isSelectingPayment={effectiveStage === CustomerDisplayStage.SelectMethod}
              />
            </div>
          )}

        {/* STATE 2 (ẢNH 2): QR WAITING FOR SCAN */}
        {displayOrder && effectiveStage === CustomerDisplayStage.QrWaiting && (
          <div className="grid flex-1 min-h-0 gap-3 sm:gap-4 lg:gap-5 md:grid-cols-[1.05fr_0.95fr] items-stretch">
            {/* Left: Order info + scan illustration */}
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex-1 min-h-0">
                <CustomerOrderSummaryCard order={displayOrder} lang={lang} compact />
              </div>
              <div className="flex shrink-0 items-center gap-3.5 rounded-3xl border border-slate-200/90 bg-white px-4 py-2.5 xl:px-5 xl:py-3.5 shadow-sm">
                <QrScanIllustration />
                <div className="min-w-0 space-y-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#1657CB]">
                    <Smartphone className="size-3.5" />
                    <span>{isEn ? "How to pay" : "Hướng dẫn thanh toán"}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900">
                    {isEn
                      ? "Open your Banking App or E-Wallet"
                      : "Mở ứng dụng Ngân hàng hoặc Ví điện tử"}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                    {isEn
                      ? "Point your camera at the QR code on the right and confirm the exact amount."
                      : "Chọn tính năng quét mã QR trên điện thoại, kiểm tra đúng số tiền và xác nhận thanh toán."}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: QR Payment Panel (Ảnh 2) */}
            <section className="flex min-h-0 flex-col items-center justify-between overflow-y-auto rounded-3xl border border-blue-200/80 bg-[#dce8f7] p-4 sm:p-5 xl:p-7 text-center shadow-sm">
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-semibold text-slate-700">
                  {isEn ? "Payment Amount" : "Số tiền thanh toán"}{" "}
                  <span className="ml-1 text-xl sm:text-2xl xl:text-3xl font-black text-[#102855] tabular-nums">
                    {fmtVnd(resolved.qrPayload?.amount ?? displayOrder.totalAmount)}
                  </span>
                </p>
                <p className="mx-auto max-w-md text-[11px] sm:text-xs xl:text-sm text-slate-700">
                  {isEn
                    ? "Scan the QR code with your payment app to complete your transaction."
                    : "Quét mã QR bằng ứng dụng thanh toán để thực hiện thanh toán."}
                </p>
              </div>

              {/* QR Box */}
              <div className="my-2 sm:my-3 flex w-full max-w-[340px] flex-col items-center justify-center rounded-3xl border border-white/80 bg-white p-3 sm:p-4 xl:p-5 shadow-md">
                {qrImage ? (
                  <img
                    src={qrImage}
                    alt={isEn ? "EPAY QR Payment Code" : "Mã QR thanh toán EPAY"}
                    className={cn(
                      "size-[clamp(150px,34dvh,272px)] object-contain transition-opacity",
                      isQrExpired && "opacity-30 grayscale",
                    )}
                  />
                ) : qrData ? (
                  <div className="flex size-[clamp(150px,34dvh,240px)] items-center justify-center">
                    <Loader2 className="size-10 animate-spin text-[#1657CB]" />
                  </div>
                ) : paymentUrl ? (
                  <div className="w-full space-y-2">
                    <iframe
                      src={paymentUrl}
                      title={isEn ? "EPAY Payment QR" : "Mã QR thanh toán EPAY"}
                      className="h-[clamp(180px,38dvh,320px)] w-full rounded-xl border-0 bg-white"
                      onLoad={() => {
                        refreshActiveOrder();
                      }}
                    />
                    <a
                      href={paymentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1657CB] hover:underline"
                    >
                      {isEn ? "Open EPAY checkout page" : "Mở trang thanh toán EPAY"}
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                ) : (
                  <div className="flex size-[clamp(150px,34dvh,240px)] flex-col items-center justify-center gap-3 px-4 text-slate-500">
                    <QrCode className="size-14 text-[#1657CB]/60" />
                    <p className="text-xs">
                      {isEn
                        ? "Preparing QR code from EPAY gateway..."
                        : "Đang khởi tạo mã QR từ cổng thanh toán EPAY..."}
                    </p>
                  </div>
                )}

                {isQrExpired && (
                  <p className="mt-2.5 rounded-lg bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 border border-rose-200">
                    {isEn
                      ? "QR code expired. Please ask cashier to refresh."
                      : "Mã QR đã hết hiệu lực. Vui lòng báo thu ngân tạo mã mới."}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs">
                  <Loader2 className="size-3.5 sm:size-4 animate-spin text-[#1657CB]" />
                  <span>{isEn ? "Waiting for response..." : "Chờ phản hồi..."}</span>
                </div>
                <p className="text-[11px] font-medium text-slate-600">
                  VietQR · Napas 247 · Mobile Banking · E-Wallets (EPAY)
                </p>
              </div>
            </section>
          </div>
        )}

        {/* STATE 3 (ẢNH 3): QR SCANNED -> PROCESSING */}
        {displayOrder && effectiveStage === CustomerDisplayStage.QrProcessing && (
          <div className="grid flex-1 min-h-0 gap-3 sm:gap-4 lg:gap-5 md:grid-cols-[0.95fr_1.05fr] items-stretch">
            {/* Left: Total + Order lines (matching Ảnh 3) */}
            <CustomerOrderSummaryCard order={displayOrder} lang={lang} />

            {/* Right: Big clean "Đang xử lý..." spinner (Ảnh 3) */}
            <section className="flex flex-col items-center justify-center rounded-3xl border border-blue-200/80 bg-[#dce8f7] p-5 sm:p-8 xl:p-10 text-center shadow-sm">
              <div className="space-y-5 sm:space-y-7 max-w-md">
                <h2 className="text-[clamp(1.5rem,3.5dvh,2.25rem)] font-black tracking-tight text-[#0f3d2e]">
                  {isEn ? "Processing..." : "Đang xử lý..."}
                </h2>

                <div className="relative mx-auto grid size-[clamp(76px,14dvh,128px)] place-items-center">
                  <div className="size-full rounded-full border-[5px] sm:border-[6px] border-slate-300/60" />
                  <div
                    aria-label={isEn ? "Processing payment" : "Đang xử lý thanh toán"}
                    className="absolute inset-0 size-full animate-spin rounded-full border-[5px] sm:border-[6px] border-transparent border-t-[#14533c] border-r-[#14533c]/60"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm sm:text-base font-semibold text-slate-800">
                    {isEn
                      ? "QR code scanned. Waiting for confirmation from your bank / e-wallet..."
                      : "Đã ghi nhận quét mã QR. Đang chờ ngân hàng / ví điện tử trả về kết quả..."}
                  </p>
                  <p className="text-xs text-slate-600">
                    {isEn
                      ? "Please do not close your banking app until confirmation appears."
                      : "Quý khách vui lòng giữ nguyên màn hình trong giây lát."}
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* STATE 4 (ẢNH 4): PAYMENT COMPLETE + BANK / E-WALLET RESULT */}
        {displayOrder && effectiveStage === CustomerDisplayStage.Paid && (
          <div className="grid flex-1 min-h-0 gap-3 sm:gap-4 lg:gap-5 md:grid-cols-[0.9fr_1.1fr] items-stretch">
            {/* Left: Counter / Phone / Receipt reminder (matching Ảnh 4) */}
            <section className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 xl:p-8 text-center shadow-sm">
              <div className="my-auto flex flex-col items-center gap-4 sm:gap-5">
                <CounterTakeawayIllustration />
                <div className="space-y-1.5 max-w-xs">
                  <p className="text-sm sm:text-base xl:text-lg font-bold text-slate-900 leading-snug">
                    {isEn
                      ? "Don't forget to take your phone and receipt"
                      : "Đừng quên mang theo điện thoại và biên lai của bạn"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {isEn
                      ? "Thank you for shopping at SASCO Duty Free. Have a pleasant flight!"
                      : "Cảm ơn Quý khách đã mua sắm tại SASCO Duty Free. Chúc Quý khách có chuyến bay tốt đẹp!"}
                  </p>
                </div>
              </div>
            </section>

            {/* Right: Checkmark + Thanh Toán Hoàn Tất + Bank/E-wallet Response (Ảnh 4) */}
            <section className="flex min-h-0 flex-col items-center justify-between overflow-y-auto rounded-3xl border border-blue-200/70 bg-gradient-to-br from-[#eef5fd] to-[#dce8f7] p-4 sm:p-5 xl:p-7 text-center shadow-sm">
              <div className="w-full max-w-lg space-y-3 sm:space-y-4 my-auto">
                <div className="flex flex-col items-center gap-2 sm:gap-2.5">
                  <div className="grid size-14 sm:size-16 xl:size-20 place-items-center rounded-full border-2 border-emerald-600 bg-emerald-50 text-emerald-700 shadow-sm">
                    <Check className="size-7 sm:size-8 xl:size-10" strokeWidth={2.5} />
                  </div>
                  <h2 className="text-xl sm:text-2xl xl:text-3xl font-black tracking-tight text-slate-900">
                    {isEn ? "Payment Complete" : "Thanh Toán Hoàn Tất"}
                  </h2>
                </div>

                <PaymentProviderResultCard
                  amount={displayOrder.totalAmount}
                  orderCode={displayOrder.code}
                  info={providerInfo}
                  lang={lang}
                />

                <Button
                  type="button"
                  size="lg"
                  onClick={() => setDismissedPaidOrderId(displayOrder.id)}
                  className="h-10 sm:h-11 w-full rounded-xl bg-[#1657CB] hover:bg-[#1249AF] text-sm font-bold text-white shadow-sm cursor-pointer"
                >
                  {isEn ? "Done" : "Hoàn tất"}
                </Button>
              </div>
            </section>
          </div>
        )}

        {/* STATE: CARD WAITING */}
        {displayOrder && effectiveStage === CustomerDisplayStage.CardWaiting && (
          <div className="grid flex-1 min-h-0 gap-3 sm:gap-4 lg:gap-5 md:grid-cols-[1.15fr_0.85fr] items-stretch">
            <CustomerOrderSummaryCard order={displayOrder} lang={lang} />

            <section className="flex min-h-0 flex-col items-center justify-center overflow-y-auto rounded-3xl border border-emerald-200/80 bg-emerald-50/70 p-5 sm:p-6 xl:p-8 text-center shadow-sm space-y-4 sm:space-y-5">
              <div className="grid size-14 sm:size-16 xl:size-20 place-items-center rounded-3xl bg-emerald-600 text-white shadow-md">
                <CreditCard className="size-7 sm:size-8 xl:size-10" />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                  {isEn ? "Tap or Insert Your Card" : "Vui lòng quẹt hoặc chạm thẻ"}
                </h2>
                <p className="text-2xl sm:text-3xl font-black text-emerald-700 tabular-nums">
                  {fmtVnd(displayOrder.totalAmount)}
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  {isEn
                    ? "Please tap, insert chip, or swipe your bank card on the EDC terminal at the counter."
                    : "Quý khách vui lòng chạm, cắm chip hoặc quẹt thẻ ngân hàng trên thiết bị EDC tại quầy."}
                </p>
              </div>
              <div className="flex flex-wrap justify-center items-center gap-2.5 text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 border border-slate-200">
                  <Wifi className="size-4 -rotate-90 text-[#1657CB]" /> Contactless
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 border border-slate-200">
                  <CreditCard className="size-4 text-emerald-600" /> Chip EMV
                </span>
              </div>
            </section>
          </div>
        )}

        {/* STATE: FAILED / CANCELLED */}
        {displayOrder &&
          (effectiveStage === CustomerDisplayStage.Failed ||
            effectiveStage === CustomerDisplayStage.Cancelled) && (
            <div className="grid flex-1 min-h-0 gap-3 sm:gap-4 lg:gap-5 md:grid-cols-[1.1fr_0.9fr] items-stretch">
              <CustomerOrderSummaryCard order={displayOrder} lang={lang} />

              <section className="flex min-h-0 flex-col items-center justify-center overflow-y-auto rounded-3xl border border-rose-200 bg-rose-50/70 p-5 sm:p-6 xl:p-8 text-center shadow-sm space-y-4">
                <div className="grid size-14 sm:size-16 xl:size-20 place-items-center rounded-full bg-rose-100 text-rose-600 border border-rose-200">
                  {effectiveStage === CustomerDisplayStage.Cancelled ? (
                    <XCircle className="size-7 sm:size-8 xl:size-10" />
                  ) : (
                    <AlertCircle className="size-7 sm:size-8 xl:size-10" />
                  )}
                </div>
                <div className="space-y-2.5 max-w-md w-full">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-bold text-rose-700">
                    {providerInfo.channelLabel}
                  </span>
                  <h2 className="text-xl sm:text-2xl xl:text-3xl font-black text-rose-950">
                    {effectiveStage === CustomerDisplayStage.Cancelled
                      ? isEn
                        ? "Transaction Cancelled"
                        : "Giao dịch đã bị hủy"
                      : isEn
                        ? "Payment Failed"
                        : "Thanh toán thất bại"}
                  </h2>
                  {resolved.activeAttempt?.failureReason && (
                    <p className="rounded-xl bg-white/90 px-4 py-2 text-xs font-semibold text-rose-700 border border-rose-200">
                      {resolved.activeAttempt.failureReason}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm text-rose-900/80">
                    {isEn
                      ? "No amount was deducted. Please contact our cashier to generate a new QR code or try another payment method."
                      : "Vui lòng liên hệ nhân viên thu ngân để tạo lại mã QR mới hoặc chọn phương thức thanh toán khác."}
                  </p>
                </div>
              </section>
            </div>
          )}
      </main>
      <footer className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 pb-2 pt-1">
        <p className={cn("text-[11px]", isStandby ? "text-sky-100/80" : "text-slate-500")}>
          {isEn ? "Developed by" : "Đơn vị phát triển"}
        </p>
        <div className="rounded-xl bg-white px-3.5 py-1.5 shadow-sm">
          <DeveloperLogos />
        </div>
      </footer>
    </div>
  );
}
