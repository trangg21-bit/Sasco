import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { CameraPlayer } from "@/features/cameras/components/CameraPlayer";
import { CameraLocationType } from "@/features/cameras/types";
import { api, ApiRoute, type CameraView } from "@/lib/admin-api";

export function GateCameraPanel({ warehouseId }: { warehouseId?: string }) {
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
          ?? available.find((camera) => Boolean(camera.ipAddress))
          ?? available[0];
        setSelectedCameraId(preferred?.id ?? "");
      })
      .catch((error) => {
        if (!cancelled) setCameraError(error instanceof Error ? error.message : "Không tải được camera.");
      });

    return () => { cancelled = true; };
  }, [warehouseId]);

  const selectedCamera = cameras.find((camera) => camera.id === selectedCameraId);

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Camera className="size-4" /> Camera giám sát
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Hình ảnh trực tiếp tại cửa hàng đang giám sát</p>
        </div>
        {cameras.length > 1 && (
          <select
            aria-label="Camera giám sát"
            value={selectedCameraId}
            onChange={(event) => setSelectedCameraId(event.target.value)}
            className="h-8 min-w-0 max-w-full rounded-lg border border-input bg-card px-2 text-xs text-foreground sm:max-w-[260px]"
          >
            {cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}
          </select>
        )}
      </div>
      <div className="p-3">
        {selectedCamera ? (
          <CameraPlayer key={selectedCamera.id} camera={selectedCamera} compact />
        ) : (
          <p role={cameraError ? "alert" : undefined} className="flex min-h-48 items-center justify-center rounded-lg bg-muted px-4 py-8 text-center text-sm text-muted-foreground">
            {cameraError || (warehouseId ? "Chưa có camera đang hoạt động cho cửa hàng này." : "Chọn cửa hàng để xem camera giám sát.")}
          </p>
        )}
      </div>
    </section>
  );
}
