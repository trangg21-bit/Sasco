import { useEffect, useState } from "react";
import { Camera, ChevronDown, Cpu, Terminal, Radio } from "lucide-react";
import { api, ApiRoute, type CameraView } from "@/lib/admin-api";
import type { CarinaBaudRate } from "@/lib/carina-reader";
import { CameraPlayer } from "@/features/cameras/components/CameraPlayer";
import { CameraLocationType } from "@/features/cameras/types";

export function GateDiagnostics({ warehouseId, connected, baudRate, lastRaw, rawHexPreview, lastReceivedAt, frameCount }: {
  warehouseId?: string;
  connected: boolean;
  baudRate: CarinaBaudRate;
  lastRaw: string;
  rawHexPreview: string;
  lastReceivedAt: Date | null;
  frameCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [cameras, setCameras] = useState<CameraView[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [cameraError, setCameraError] = useState("");
  useEffect(() => {
    let cancelled = false;
    setCameras([]);
    setSelectedCameraId("");
    setCameraError("");
    if (!warehouseId) return;
    api<CameraView[]>(`${ApiRoute.Cameras}?${new URLSearchParams({ warehouseId })}`)
      .then((data) => {
        if (cancelled) return;
        const available = data.filter((camera) => camera.isActive);
        setCameras(available);
        const preferred = available.find((camera) => camera.locationType === CameraLocationType.Gate)
          ?? available.find((camera) => Boolean(camera.ipAddress)) ?? available[0];
        setSelectedCameraId(preferred?.id ?? "");
      }).catch((error) => { if (!cancelled) setCameraError(error instanceof Error ? error.message : "Không tải được camera."); });
    return () => { cancelled = true; };
  }, [warehouseId]);
  const selectedCamera = cameras.find((camera) => camera.id === selectedCameraId);
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <button type="button" aria-expanded={open} aria-controls="gate-diagnostics-content" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-primary/5">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Cpu className="size-4" /></span>
          <span className="text-sm font-semibold text-foreground">Thiết bị & camera</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">Chẩn đoán kết nối</span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div id="gate-diagnostics-content" className="grid items-start gap-4 border-t border-border bg-muted/20 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-primary"><Radio className="size-4" />Thiết bị đọc RFID</h3>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${connected ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}><span className={`size-1.5 rounded-full bg-current ${connected ? "motion-safe:animate-pulse" : ""}`} />{connected ? "Đã kết nối" : "Chưa kết nối"}</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-4">
              {[
                ["Tốc độ truyền", `${baudRate.toLocaleString("vi-VN")} bps`],
                ["Cấu hình", "8N1 · Không handshake"],
                ["Bản tin hợp lệ", frameCount.toLocaleString("vi-VN")],
                ["Nhận gần nhất", lastReceivedAt?.toLocaleTimeString("vi-VN") ?? "Chưa có dữ liệu"],
              ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="mb-1 text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm font-semibold tabular-nums text-foreground">{value}</dd></div>)}
            </dl>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <h3 className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-primary"><Terminal className="size-4" />Bản tin gần nhất</h3>
            <div className="mx-3 mb-3 rounded-lg bg-slate-950 px-3 py-4 font-mono text-xs leading-relaxed"><code className={lastRaw ? "break-all text-emerald-300" : "text-slate-400"}>{lastRaw || (lastReceivedAt ? "Đã nhận byte serial, chưa có dòng hoàn chỉnh." : "Đang chờ dữ liệu từ thiết bị…")}</code></div>
            {rawHexPreview && (
              <div className="px-4 pb-3 text-xs text-muted-foreground">
                <p>Byte nhận gần nhất (HEX)</p>
                <code className="mt-1 block break-words text-foreground">{rawHexPreview}</code>
              </div>
            )}
            <p className="px-4 pb-3 text-xs text-muted-foreground">Cấu trúc: <span className="font-mono">&gt;T · PC · EPC · CRLF</span></p>
          </div>
        </div>
        <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-primary"><Camera className="size-4" />Camera giám sát</h3>
            {cameras.length > 0 && <select aria-label="Camera giám sát" value={selectedCameraId} onChange={(event) => setSelectedCameraId(event.target.value)} className="h-8 min-w-0 max-w-full flex-1 rounded-lg border border-input bg-card px-2 text-xs text-foreground sm:max-w-[240px]">
              {cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}
            </select>}
          </div>
          <div className="p-3">
            {selectedCamera ? <CameraPlayer key={selectedCamera.id} camera={selectedCamera} compact /> : <p role={cameraError ? "alert" : undefined} className="flex min-h-40 items-center justify-center rounded-lg bg-muted px-4 py-8 text-center text-sm text-muted-foreground">{cameraError || "Chưa có camera cho cửa hàng này."}</p>}
          </div>
        </div>
      </div>}
    </section>
  );
}
