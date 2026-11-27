import { useEffect, useState } from "react";
import { Video, Loader2, ChevronDown, Clock3, DoorClosed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api, ApiRoute, type CameraView, type GateCameraMapping, type RfidGateAlertView } from "@/lib/admin-api";
import { CameraPlayer } from "./CameraPlayer";

/** For the POC, show live video explicitly; historical playback is not configured. */
export function CameraPlaybackModal({ alert, open, onClose }: {
  alert: RfidGateAlertView | null;
  open: boolean;
  onClose: () => void;
}) {
  const [cameras, setCameras] = useState<CameraView[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open || !alert) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setCameras([]);
    setCameraId("");
    const query = new URLSearchParams({ warehouseId: alert.warehouseId });
    const gateQuery = new URLSearchParams({ warehouseId: alert.warehouseId, gateName: alert.gateName });
    Promise.all([
      api<CameraView[]>(`${ApiRoute.Cameras}?${query}`),
      api<GateCameraMapping[]>(`${ApiRoute.CamerasByGate}?${gateQuery}`),
    ]).then(([available, mappings]) => {
      if (cancelled) return;
      const active = available.filter((camera) => camera.isActive);
      setCameras(active);
      const associated = active.find((camera) => camera.id === alert.cameraId)
        ?? active.find((camera) => mappings.some((mapping) => mapping.cameraId === camera.id && mapping.isDefault))
        ?? active.find((camera) => mappings.some((mapping) => mapping.cameraId === camera.id));
      setCameraId(associated?.id ?? active[0]?.id ?? "");
    }).catch((reason) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : "Không tải được camera.");
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, alert?.id, alert?.warehouseId, alert?.gateName, alert?.cameraId]);
  const camera = cameras.find((item) => item.id === cameraId);
  return (
    <Dialog open={open && !!alert} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-[760px] flex-col gap-0 overflow-hidden rounded-2xl p-0">
        <DialogHeader className="shrink-0 border-b border-primary/20 bg-gradient-to-r from-primary/15 via-primary/5 to-card px-5 py-4 pr-12 text-left">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm"><Video className="size-5" /></span>
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-base font-bold text-primary">Camera trực tiếp tại cổng</DialogTitle>
              <DialogDescription className="flex items-center gap-1.5 text-xs font-medium text-foreground/75">
                <DoorClosed className="size-3.5 shrink-0" />
                {alert?.gateName} (chưa có video xem lại thời điểm cảnh báo)
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="px-4 pb-4 pt-3 sm:px-5">
            {!loading && !error && cameras.length > 0 && <div className="mb-3 flex items-center gap-3">
              <label htmlFor="gate-live-camera" className="text-xs font-semibold text-primary">Camera</label>
              <div className="relative min-w-0 flex-1">
                <select id="gate-live-camera" value={cameraId} onChange={(event) => setCameraId(event.target.value)} className="h-9 w-full appearance-none truncate rounded-lg border border-primary/20 bg-primary/5 py-1.5 pl-3 pr-9 text-sm font-medium text-foreground outline-none focus:ring-2 focus:ring-ring/30">
                  {cameras.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-2.5 size-4 text-muted-foreground" />
              </div>
            </div>}
            {loading ? <p role="status" className="flex aspect-video items-center justify-center gap-2 rounded-xl bg-muted text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Đang kết nối camera…</p>
              : error ? <p role="alert" className="rounded-xl bg-destructive/5 p-6 text-sm text-destructive">{error}</p>
              : camera ? <CameraPlayer key={camera.id} camera={camera} compact />
              : <p className="rounded-xl bg-muted py-16 text-center text-sm text-muted-foreground">Cửa hàng chưa có camera hoạt động.</p>}
          </div>
          {alert && <div className="border-t border-destructive/15 bg-destructive/5 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
              <p className="min-w-0 break-words text-sm font-semibold text-foreground">{alert.productName || alert.skuName || "Hàng cần kiểm tra"}</p>
              <span className="flex shrink-0 items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"><Clock3 className="size-3.5" />Cảnh báo lúc {new Date(alert.lastReadAt).toLocaleTimeString("vi-VN")}</span>
            </div>
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">EPC · {alert.epc}</p>
          </div>}
        </div>
        <div className="shrink-0 flex justify-end border-t border-border px-5 py-2.5"><Button size="sm" className="rounded-lg px-6 font-semibold shadow-sm" onClick={onClose}>Đóng</Button></div>
      </DialogContent>
    </Dialog>
  );
}
