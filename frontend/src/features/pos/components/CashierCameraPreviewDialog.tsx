import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { Video, ExternalLink, ShieldCheck, Clock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AppRoute, CameraView } from "@/lib/admin-api";
import { CameraPlayer } from "@/features/cameras/components/CameraPlayer";

interface CashierCameraPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  camera: CameraView | null;
}

export function CashierCameraPreviewDialog({
  open,
  onClose,
  camera,
}: CashierCameraPreviewDialogProps) {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    if (!open) return;
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, [open]);

  if (!camera) return null;

  const formattedTime = currentTime.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-2xl">
        {/* Header chuẩn SASCO */}
        <div className="flex items-center justify-between border-b border-slate-200/90 bg-slate-50/70 px-6 py-4 pr-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#1657CB] border border-blue-100 shadow-xs">
              <Video className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>{camera.name || "Camera Quầy thu ngân (POS)"}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                  <span className="size-1.5 rounded-full bg-rose-600 animate-pulse" />
                  REC
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Vị trí: Giám sát quầy thu ngân POS · {camera.code}
                {camera.ipAddress ? ` · IP: ${camera.ipAddress}` : ""}
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Thân popup: Video Stream */}
        <div className="p-5 space-y-4 bg-white">
          <CameraPlayer
            camera={camera}
            compact
            fit="cover"
            className="w-full aspect-video rounded-xl overflow-hidden shadow-sm border-0 bg-transparent"
          />

          {/* Dải thông tin an ninh */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 border border-slate-200/80">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
              <span>Camera an ninh quầy bán hàng đang hoạt động & ghi hình liên tục.</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
              <Clock className="size-3.5 text-slate-400" />
              <span>Thời gian thực: {formattedTime}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between">
          <Link
            to={AppRoute.Cameras}
            onClick={onClose}
            className="text-xs text-[#1657CB] hover:underline flex items-center gap-1.5 font-medium"
          >
            <span>Mở phân hệ Giám sát camera toàn hệ thống</span>
            <ExternalLink className="size-3.5" />
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-xs h-8.5 px-4 border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Đóng cửa sổ
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

