import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Radio, ShieldAlert, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { WorkspaceScope } from "@/constants/warehouse.constants";
import { Button } from "@/components/ui/button";
import { useMyWarehouses } from "@/hooks/rfid.hooks";
import { api, ApiRoute, AppRoute, HttpMethod, Permission, RfidGateResolutionStatus, RfidGateStatus, type RfidGateAlertView, type VerifyGateEpcResult } from "@/lib/admin-api";
import type { CarinaReport } from "@/lib/carina-reader";
import { gateAlarm } from "@/lib/gate-alarm";
import { CameraPlaybackModal } from "@/features/cameras/components/CameraPlaybackModal";
import { ActiveAlertBanner } from "./components/ActiveAlertBanner";
import { GateSnapshotModal } from "./components/GateSnapshotModal";
import { ResolveAlertDialog } from "./components/ResolveAlertDialog";
import { useGateSerialReader } from "./hooks/useGateSerialReader";
import { GATE_STATUS_LABEL, GATE_STATUS_TONE, type GateReadItem, type GateSnapshotItem } from "./types";
import { GateStorageKey, gatePreferenceKey, readGatePreference, saveGatePreference } from "./gate-preferences";

import { GateMonitoringContext } from "./gate-monitoring-context";
import { useWarehouseRealtime } from "@/hooks/use-warehouse-realtime";
import { RealtimeTopic } from "@/constants/realtime.constants";

const GATE_VERIFY_INTERVAL_MS = 30_000;
const GATE_UI_INTERVAL_MS = 200;
const DEFAULT_GATE_NAME = "Cổng chính";

function gateReadKey(warehouseId: string, gateName: string, epc: string) {
  return `${warehouseId}:${gateName}:${epc}`;
}

function useGateMonitorState() {
  const lastVerify = useRef(new Map<string, number>());
  const [capturingEpcs, setCapturingEpcs] = useState(false);
  const epcConsumer = useRef<((report: CarinaReport) => void) | null>(null);
  const captureEpcs = useCallback((consumer: (report: CarinaReport) => void) => {
    if (epcConsumer.current) throw new Error("Thiết bị đang được dùng ở màn quét khác.");
    epcConsumer.current = consumer;
    setCapturingEpcs(true);
    return () => { if (epcConsumer.current === consumer) { epcConsumer.current = null; lastVerify.current.clear(); setCapturingEpcs(false); } };
  }, []);
  const auth = useAuth();
  const { warehouse: workspaceWarehouse } = useWorkspace();
  const canRead = auth.can(Permission.RfidRead, Permission.RfidWrite);

  const { data: warehouses = [] } = useMyWarehouses(canRead);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const [gateName, setGateName] = useState("Cổng chính - Cửa hàng T2");
  const configurationKey = gatePreferenceKey(GateStorageKey.Configuration, auth.user?.id);
  const deviceKey = gatePreferenceKey(GateStorageKey.Device, auth.user?.id);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const hydratedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!warehouses.length || hydratedKey.current === configurationKey) return;
    hydratedKey.current = configurationKey;
    const saved = readGatePreference(configurationKey) as { warehouseId?: unknown; gateName?: unknown } | null;
    if (saved && typeof saved === "object") {
      if (typeof saved.warehouseId === "string" && warehouses.some((warehouse) => warehouse.id === saved.warehouseId)) setSelectedWarehouseId(saved.warehouseId);
      if (typeof saved.gateName === "string" && saved.gateName.trim()) setGateName(saved.gateName);
    }
    setPreferencesReady(true);
  }, [configurationKey, warehouses]);
  useEffect(() => {
    if (preferencesReady && warehouses.some((warehouse) => warehouse.id === selectedWarehouseId)) saveGatePreference(configurationKey, { warehouseId: selectedWarehouseId, gateName });
  }, [configurationKey, preferencesReady, selectedWarehouseId, gateName, warehouses]);

  // Tab: realtime | history


  // Nhật ký quét trực tiếp tại cổng
  const [readItems, setReadItems] = useState<GateReadItem[]>([]);

  // Danh sách cảnh báo đỏ chưa xử lý trong phiên
  const [activeAlerts, setActiveAlerts] = useState<RfidGateAlertView[]>([]);
  const [popupOpen, setPopupOpen] = useState(false);

  // Hộp thoại xử lý cảnh báo
  const [resolvingAlert, setResolvingAlert] = useState<RfidGateAlertView | null>(null);

  // Xem lại video thời điểm cảnh báo
  const [playbackAlert, setPlaybackAlert] = useState<RfidGateAlertView | null>(null);

  // Xem chi tiết ảnh snapshot thời điểm quét
  const [snapshotItem, setSnapshotItem] = useState<GateSnapshotItem | GateReadItem | RfidGateAlertView | null>(null);

  // Âm thanh cảnh báo
  const [soundMuted, setSoundMuted] = useState(false);

  // Trạng thái backend
  const [backendOnline, setBackendOnline] = useState(true);
  const inFlight = useRef(new Set<string>());
  const duplicateReads = useRef(new Map<string, {count:number;lastSeenAt:Date;rawFrame:string;warehouseId:string;gateName:string}>());
  const duplicateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (duplicateTimer.current !== null) clearTimeout(duplicateTimer.current); gateAlarm.stop(); }; }, []);

  // Khởi tạo kho mặc định
  useEffect(() => {
    if (warehouses.length > 0 && !selectedWarehouseId) {
      const preferred =
        workspaceWarehouse &&
        workspaceWarehouse !== WorkspaceScope.Unselected &&
        warehouses.some((w) => w.id === workspaceWarehouse)
          ? workspaceWarehouse
          : warehouses[0]!.id;
      setSelectedWarehouseId((current) => current || preferred);
    }
  }, [warehouses, selectedWarehouseId, workspaceWarehouse]);

  const selectedWarehouse = warehouses.find((w) => w.id === selectedWarehouseId);
  const reloadAlerts = useCallback(() => {
    if (!selectedWarehouseId) return;
    const query = new URLSearchParams({
      warehouseId: selectedWarehouseId,
      resolutionStatus: RfidGateResolutionStatus.Open,
      page: "1",
      pageSize: "100",
    });
    void api<{ items: RfidGateAlertView[] }>(`${ApiRoute.RfidGateAlerts}?${query}`)
      .then((result) => setActiveAlerts(result.items))
      .catch(() => {});
  }, [selectedWarehouseId]);
  useWarehouseRealtime([selectedWarehouseId], [RealtimeTopic.Gate], reloadAlerts, reloadAlerts);

  // Xử lý khi nhận được 1 bản tin EPC từ Carina (hoặc quét thử thủ công)
  const handleProcessEpc = useCallback(
    async (report: CarinaReport) => {
      const epc = report.epc.trim().toUpperCase();
      const now = new Date();

      if (!selectedWarehouseId) {
        toast.error("Vui lòng chọn cửa hàng/kho cần giám sát trước.");
        return;
      }

      const readGateName = gateName.trim() || DEFAULT_GATE_NAME;
      const key = gateReadKey(selectedWarehouseId, readGateName, epc);
      const previous = lastVerify.current.get(key);
      if (inFlight.current.has(key) || (previous !== undefined && now.getTime() - previous < GATE_VERIFY_INTERVAL_MS)) {
        const pending = duplicateReads.current.get(epc);
        duplicateReads.current.set(epc, {count:(pending?.count ?? 0)+1,lastSeenAt:now,rawFrame:report.raw,warehouseId:selectedWarehouseId,gateName:readGateName});
        if (duplicateTimer.current === null) duplicateTimer.current = setTimeout(() => {
          duplicateTimer.current = null;
          const updates = duplicateReads.current;
          duplicateReads.current = new Map();
          if (alive.current) {
            setReadItems(items => items.map(item => {
            const update = updates.get(item.epc);
              return update ? {...item,lastSeenAt:update.lastSeenAt,readCount:item.readCount+update.count,rawFrame:update.rawFrame} : item;
            }));
            setActiveAlerts(alerts => alerts.map(alert => {
              const update = updates.get(alert.epc);
              return update && update.warehouseId === alert.warehouseId && update.gateName === alert.gateName
                ? { ...alert, lastReadAt: update.lastSeenAt.toISOString(), readCount: alert.readCount + update.count } : alert;
            }));
          }
        }, GATE_UI_INTERVAL_MS);
        return;
      }
      inFlight.current.add(key);

      // 2. Gửi yêu cầu đối chiếu lên Backend
      try {
        const res = await api<VerifyGateEpcResult>(
          ApiRoute.RfidGateVerify,
          HttpMethod.Post,
          {
            warehouseId: selectedWarehouseId,
            gateName: readGateName,
            epc,
            rawFrame: report.raw,
          },
        );

        if (!alive.current) return;
        lastVerify.current.set(key, now.getTime());
        setBackendOnline(true);

        const newItem: GateReadItem = {
          epc,
          firstSeenAt: now,
          lastSeenAt: now,
          readCount: 1,
          status: res.status,
          statusLabel: GATE_STATUS_LABEL[res.status] || res.status,
          tone: GATE_STATUS_TONE[res.status] || "neutral",
          ...(res.tag?.skuCode != null ? { skuCode: res.tag.skuCode } : {}),
          ...(res.tag?.skuName != null ? { skuName: res.tag.skuName } : {}),
          ...(res.tag?.productName != null ? { productName: res.tag.productName } : {}),
          ...(res.tag?.unit != null ? { unit: res.tag.unit } : {}),
          ...(res.alert ? { alertId: res.alert.id } : {}),
          ...(res.snapshotUrl != null ? { snapshotUrl: res.snapshotUrl } : {}),
          ...(res.cameraName != null ? { cameraName: res.cameraName } : {}),
          ...(res.cameraId != null ? { cameraId: res.cameraId } : {}),
          rawFrame: report.raw,
          message: res.message,
        };

        setReadItems((prev) => [newItem, ...prev.filter((p) => p.epc !== epc)]);

        if (res.shouldAlarm) {
          const { alert } = res;
          if (alert && alert.resolutionStatus !== RfidGateResolutionStatus.Resolved) {
            setActiveAlerts((prev) => {
              const existing = prev.find((a) => a.id === alert.id);
              const nextAlert = existing
                ? { ...alert, readCount: Math.max(alert.readCount, existing.readCount + 1) }
                : alert;
              return existing
                ? prev.map((a) => (a.id === nextAlert.id ? nextAlert : a))
                : [nextAlert, ...prev];
            });
            setPopupOpen(true);
            gateAlarm.start();
          }

        } else {
          // Thẻ hợp lệ / không vi phạm -> tiếng bíp nhẹ
          gateAlarm.beep(600, 70);
        }
      } catch (err: unknown) {
        if (!alive.current) return;
        setBackendOnline(false);
        const errMsg =
          err instanceof Error
            ? err.message
            : "Mất kết nối máy chủ backend.";

        // Quy tắc 6: Lỗi API hoặc mất mạng phải hiển thị Chưa xác minh / Mất kết nối
        const unverifiedItem: GateReadItem = {
          epc,
          firstSeenAt: now,
          lastSeenAt: now,
          readCount: 1,
          status: RfidGateStatus.Unverified,
          statusLabel: "Chưa xác minh",
          tone: "warning",
          rawFrame: report.raw,
          message: `Lỗi kết nối máy chủ: ${errMsg} (Cần kiểm tra thủ công)`,
        };

        setReadItems((prev) => [unverifiedItem, ...prev.filter((p) => p.epc !== epc)]);
        toast.warning(`Không thể xác minh mã ${epc}: ${errMsg}`);
      } finally {
        inFlight.current.delete(key);
      }
    },
    [selectedWarehouseId, gateName],
  );

  // Hook kết nối máy đọc Carina qua Web Serial
  const {
    connected,
    connecting,
    error: serialError,
    lastRaw,
    rawHexPreview,
    lastReceivedAt,
    frameCount,
    baudRate,
    setBaudRate,
    connect: openSerial,
    disconnect,
  } = useGateSerialReader({
    onFrame: (report) => { if (epcConsumer.current) epcConsumer.current(report); else void handleProcessEpc(report); },
    preferenceKey: deviceKey,
    enabled: canRead && preferencesReady && warehouses.some((warehouse) => warehouse.id === selectedWarehouseId),
  });

  function connect() {
    if (!canRead) {
      toast.error("Tài khoản chưa có quyền đọc RFID cổng an ninh.");
      return;
    }
    const warehouseId = selectedWarehouseId || warehouses[0]?.id;
    if (!warehouseId) {
      toast.error("Không tìm thấy kho/cửa hàng được phân quyền để kết nối cổng.");
      return;
    }
    if (!selectedWarehouseId) {
      setSelectedWarehouseId(warehouseId);
    }
    void openSerial();
  }

  // Tiếp nhận cảnh báo
  async function handleAcknowledgeAlert(al: RfidGateAlertView) {
    try {
      const updated = await api<RfidGateAlertView>(
        `${ApiRoute.RfidGateAlerts}/${al.id}`,
        HttpMethod.Patch,
        {
          resolutionStatus: RfidGateResolutionStatus.Acknowledged,
          resolutionNote: "Nhân viên an ninh đã tiếp nhận cảnh báo tại hiện trường.",
        },
      );
      setActiveAlerts((prev) =>
        prev.map((item) => (item.id === al.id ? {
          ...updated,
          readCount: Math.max(item.readCount, updated.readCount),
          lastReadAt: Date.parse(item.lastReadAt) > Date.parse(updated.lastReadAt) ? item.lastReadAt : updated.lastReadAt,
        } : item)),
      );
      toast.info(`Đã tiếp nhận cảnh báo EPC ${al.epc}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tiếp nhận cảnh báo.");
    }
  }

  // Khi đóng thành công cảnh báo từ hộp thoại
  function handleAlertResolved(updated: RfidGateAlertView) {
    gateAlarm.stop();
    lastVerify.current.delete(gateReadKey(updated.warehouseId, updated.gateName, updated.epc));
    setActiveAlerts((prev) => prev.filter((item) => item.id !== updated.id));
  }

  function handleToggleSound() {
    const muted = gateAlarm.toggleMute();
    setSoundMuted(muted);
    toast.info(muted ? "Đã tắt âm thanh cảnh báo." : "Đã bật âm thanh cảnh báo.");
  }

  return { captureEpcs, capturingEpcs, canRead, warehouses, selectedWarehouseId, setSelectedWarehouseId, gateName, setGateName, selectedWarehouse, readItems, setReadItems, activeAlerts, popupOpen, setPopupOpen, resolvingAlert, setResolvingAlert, playbackAlert, setPlaybackAlert, snapshotItem, setSnapshotItem, soundMuted, backendOnline, connected, connecting, serialError, lastRaw, rawHexPreview, lastReceivedAt, frameCount, baudRate, setBaudRate, connect, disconnect, handleAcknowledgeAlert, handleAlertResolved, handleToggleSound };
}

export type GateMonitoringValue = ReturnType<typeof useGateMonitorState>;

export function GateMonitoringProvider({ children }: { children: ReactNode }) {
  const monitor = useGateMonitorState();
  const { activeAlerts, popupOpen, setPopupOpen } = monitor;
  const previousAlertIds = useRef(new Set<string>());
  useEffect(() => {
    if (activeAlerts.length === 0) setPopupOpen(false);
    else if (activeAlerts.some((alert) => !previousAlertIds.current.has(alert.id))) setPopupOpen(true);
    previousAlertIds.current = new Set(activeAlerts.map((alert) => alert.id));
  }, [activeAlerts, setPopupOpen]);
  return (
    <GateMonitoringContext.Provider value={monitor}>
      {children}
      {monitor.canRead && (monitor.connected || monitor.activeAlerts.length > 0) && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-xl border bg-card px-4 py-3 shadow-lg">
          <span className="relative flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
            {monitor.connected && <span className="absolute inset-0 rounded-full bg-primary/15 motion-safe:animate-ping" />}
            <Radio className={monitor.connected ? "relative size-4 text-primary motion-safe:animate-pulse" : "relative size-4 text-muted-foreground"} />
          </span>
          <Link to={AppRoute.RfidGate} className="text-sm font-medium">{monitor.capturingEpcs ? "Đang quét EPC" : monitor.connected ? "Đang giám sát" : "Đã ngắt kết nối"}</Link>
          {monitor.activeAlerts.length > 0 && <Button size="sm" variant="destructive" onClick={() => setPopupOpen(true)}>Cảnh báo ({monitor.activeAlerts.length})</Button>}
        </div>
      )}
      {monitor.canRead && popupOpen && activeAlerts.length > 0 && !monitor.resolvingAlert && !monitor.playbackAlert && !monitor.snapshotItem && (
        <section aria-labelledby="rfid-gate-alert-title" className="fixed right-4 top-20 z-40 flex max-h-[min(32rem,calc(100dvh-10rem))] w-[calc(100%-2rem)] max-w-sm flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <header className="flex shrink-0 items-center gap-2 border-b border-border bg-destructive/5 px-3 py-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive"><ShieldAlert className="size-4" aria-hidden="true" /></span>
            <h2 id="rfid-gate-alert-title" className="flex-1 text-sm font-semibold text-foreground">Cảnh báo an ninh cổng ra</h2>
            <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Đóng nhắc nhở cảnh báo" onClick={() => setPopupOpen(false)}><X className="size-4" /></Button>
          </header>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
            <ActiveAlertBanner alerts={activeAlerts} onAcknowledge={monitor.handleAcknowledgeAlert} onResolve={monitor.setResolvingAlert} onViewVideo={monitor.setPlaybackAlert} onOpenSnapshot={monitor.setSnapshotItem} onToggleSound={monitor.handleToggleSound} soundMuted={monitor.soundMuted} />
          </div>
        </section>
      )}
      <ResolveAlertDialog alert={monitor.resolvingAlert} open={!!monitor.resolvingAlert} onOpenChange={(open) => { if (!open) monitor.setResolvingAlert(null); }} onResolved={monitor.handleAlertResolved} />
      <CameraPlaybackModal alert={monitor.playbackAlert} open={!!monitor.playbackAlert} onClose={() => monitor.setPlaybackAlert(null)} />
      <GateSnapshotModal item={monitor.snapshotItem} open={!!monitor.snapshotItem} onClose={() => monitor.setSnapshotItem(null)} onViewVideo={monitor.setPlaybackAlert} />
    </GateMonitoringContext.Provider>
  );
}
