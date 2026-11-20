import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CreditCard,
  DoorClosed,
  Maximize2,
  Mic,
  Package,
  Radio,
  RotateCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiUrl, CameraView } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { CAMERA_LOCATION_LABEL, CameraStreamType } from "../types";

const LOCATION_ICONS: Record<string, typeof Video> = {
  cashier: CreditCard,
  transaction: Mic,
  shelf: Package,
  gate: DoorClosed,
};

export function CameraPlayer({
  camera,
  onEnlarge,
  className,
  autoPlay = true,
  compact = false,
  fit = "cover",
}: {
  camera: CameraView;
  onEnlarge?: (cam: CameraView) => void;
  className?: string;
  autoPlay?: boolean;
  compact?: boolean;
  fit?: "cover" | "contain";
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [muted, setMuted] = useState(camera.locationType !== "transaction");
  const [retryKey, setRetryKey] = useState(0);

  const isConfigured = Boolean(
    (camera.ipAddress && camera.ipAddress.trim()) ||
    (camera.streamType !== CameraStreamType.Unconfigured && camera.streamUrl),
  );

  const isSample = camera.streamType === CameraStreamType.Sample;
  const LocationIcon = LOCATION_ICONS[camera.locationType] || Video;

  useEffect(() => {
    setIsPlaying(false);
    setHasError(false);
  }, [camera.streamUrl, camera.streamType, retryKey]);

  function handleRetry() {
    setHasError(false);
    setRetryKey((k) => k + 1);
    if (videoRef.current) {
      videoRef.current.load();
    }
  }

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-slate-950 text-white shadow-2xs transition-all",
        className,
      )}
    >
      {/* Thanh tiêu đề phía trên của Camera */}
      <div className={compact ? "absolute right-3 top-3 z-10 flex items-center gap-2" : "flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-3 py-2 text-xs backdrop-blur-xs z-10"}>
        <div className={compact ? "hidden" : "flex items-center gap-2 min-w-0"}>
          <div className="grid size-6 shrink-0 place-items-center rounded-md bg-white/10 text-white">
            <LocationIcon className="size-3.5" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-white truncate text-[12px] leading-tight">
              {camera.name}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              {CAMERA_LOCATION_LABEL[camera.locationType] || camera.locationName} · {camera.code}
            </p>
          </div>
        </div>

        {/* Trạng thái phát trực tiếp */}
        <div className="flex items-center gap-2 shrink-0">
          {isConfigured && !hasError ? (
            <div className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border", compact ? "bg-slate-950/85 text-emerald-300 border-white/15 shadow-md backdrop-blur-md" : "bg-emerald-500/20 text-emerald-400 border-emerald-500/30")}>
              <span className="size-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>{isPlaying ? "Trực tiếp" : "Đang kết nối"}</span>
            </div>
          ) : hasError ? (
            <div className="flex items-center gap-1.5 rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-400 border border-red-500/30">
              <AlertTriangle className="size-3" />
              <span>Mất kết nối stream</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300 border border-amber-500/30">
              <span>Chưa cấu hình</span>
            </div>
          )}

          {isSample && (
            <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-medium text-blue-300 border border-blue-500/30">
              Video minh họa POC
            </span>
          )}
        </div>
      </div>

      {/* Vùng phát Video hoặc thông báo trạng thái */}
      <div className={cn("relative aspect-video w-full flex items-center justify-center overflow-hidden rounded-xl", compact ? "bg-transparent max-h-[48vh]" : "bg-slate-900")}>
        {isConfigured && !hasError ? (
          camera.ipAddress ? (
            <img
              key={retryKey}
              src={apiUrl(`/cameras/${camera.id}/stream?_t=${retryKey}`)}
              alt={camera.name}
              onLoad={() => setIsPlaying(true)}
              onError={() => setHasError(true)}
              className={cn("h-full w-full select-none rounded-xl", fit === "cover" ? "object-cover" : "object-contain")}
            />
          ) : (
            <video
              ref={videoRef}
              key={retryKey}
              src={camera.streamUrl}
              autoPlay={autoPlay}
              playsInline
              muted={muted}
              loop
              onPlaying={() => setIsPlaying(true)}
              onError={() => setHasError(true)}
              className={cn("h-full w-full rounded-xl", fit === "cover" ? "object-cover" : "object-contain")}
            />
          )
        ) : (
          <div className="flex flex-col items-center justify-center p-6 text-center text-slate-400 space-y-2">
            <div className="grid size-12 place-items-center rounded-2xl bg-white/5 text-amber-400/80 border border-white/10">
              <VideoOff className="size-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-200">
                {hasError ? "Lỗi tải luồng camera" : "Chưa kết nối luồng camera thực tế"}
              </p>
              <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                {hasError
                  ? "Không thể tải luồng video từ cổng streaming. Vui lòng kiểm tra lại thiết bị."
                  : "Đang chờ thiết lập RTSP/WebRTC từ VMS/NVR của đơn vị TTPTPM."}
              </p>
            </div>
            {hasError && (
              <Button
                type="button"
                size="sm"
                onClick={handleRetry}
                className="mt-2 h-7 text-xs bg-slate-800 border border-slate-700 text-white hover:bg-slate-700 gap-1.5 cursor-pointer"
              >
                <RotateCw className="size-3" /> Thử lại
              </Button>
            )}
          </div>
        )}

        {/* Thanh công cụ trôi nổi bên dưới */}
        <div className="absolute bottom-2 right-2 flex items-center gap-1.5 opacity-90 transition-opacity">
          {camera.locationType === "transaction" && isConfigured && (
            <button
              type="button"
              onClick={() => setMuted(!muted)}
              className="grid size-7 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/90 backdrop-blur-xs text-xs"
              title={muted ? "Bật âm thanh giao dịch" : "Tắt âm thanh"}
            >
              {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5 text-primary" />}
            </button>
          )}

          {isConfigured && (
            <button
              type="button"
              onClick={handleRetry}
              className="grid size-7 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/90 backdrop-blur-xs text-xs"
              title="Làm mới luồng video"
            >
              <RotateCw className="size-3.5" />
            </button>
          )}

          {onEnlarge && (
            <button
              type="button"
              onClick={() => onEnlarge(camera)}
              className="grid size-7 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/90 backdrop-blur-xs text-xs"
              title="Xem toàn màn hình"
            >
              <Maximize2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
