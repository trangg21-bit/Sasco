import { BellOff, Camera, CheckCircle2, DoorClosed, Clock3, Video, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/StatusBadge";
import { RfidGateResolutionStatus, type RfidGateAlertView } from "@/lib/admin-api";

export function ActiveAlertBanner({ alerts, onAcknowledge, onResolve, onViewVideo, onOpenSnapshot, onToggleSound, soundMuted }: {
  alerts: RfidGateAlertView[];
  onAcknowledge: (alert: RfidGateAlertView) => void;
  onResolve: (alert: RfidGateAlertView) => void;
  onViewVideo?: (alert: RfidGateAlertView) => void;
  onOpenSnapshot?: (alert: RfidGateAlertView) => void;
  onToggleSound: () => void;
  soundMuted: boolean;
}) {
  if (!alerts.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-foreground" aria-live="polite" aria-atomic="true">
          <span className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-destructive/10 text-destructive tabular-nums">{alerts.length}</span>
          sản phẩm cần kiểm tra
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onToggleSound} className="gap-2 rounded-lg">
          {soundMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          {soundMuted ? "Bật chuông" : "Tắt chuông"}
        </Button>
      </div>
      <div className="space-y-3">
        {alerts.map((alert, index) => (
          <article key={alert.id} className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-medium text-muted-foreground tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="break-words text-base font-semibold leading-relaxed text-foreground">{alert.productName || alert.skuName || "Sản phẩm chưa gán tên"}</h3>
                  {alert.skuCode && <p className="text-xs text-muted-foreground">SKU · {alert.skuCode}</p>}
                </div>
                <div className="shrink-0"><StatusBadge status={alert.resolutionStatus === RfidGateResolutionStatus.Acknowledged ? "Đã tiếp nhận" : "Chưa thanh toán"} tone={alert.resolutionStatus === RfidGateResolutionStatus.Acknowledged ? "warning" : "danger"} /></div>
              </div>
              <div className="rounded-lg bg-muted/50 px-3 py-2.5">
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Mã thẻ EPC</p>
                <p className="break-all font-mono text-sm tracking-wide text-foreground select-all">{alert.epc}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <dt className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground"><DoorClosed className="size-3.5" />Vị trí phát hiện</dt>
                  <dd className="break-words font-medium text-foreground">{alert.gateName}</dd>
                </div>
                <div>
                  <dt className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="size-3.5" />Lần đọc cuối</dt>
                  <dd className="font-medium tabular-nums text-foreground">{new Date(alert.lastReadAt).toLocaleTimeString("vi-VN")}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-xs text-muted-foreground">Lượt đọc</dt>
                  <dd className="font-medium tabular-nums text-foreground">{alert.readCount.toLocaleString("vi-VN")} lượt</dd>
                </div>
              </dl>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/20 px-4 py-3 sm:px-5">
              {onOpenSnapshot && <Button type="button" size="sm" variant="outline" onClick={() => onOpenSnapshot(alert)} className="gap-1.5 rounded-lg"><Camera className="size-4 text-sky-500" />Xem ảnh</Button>}
              {onViewVideo && <Button type="button" size="sm" variant="outline" onClick={() => onViewVideo(alert)} className="gap-1.5 rounded-lg"><Video className="size-4" />Xem video</Button>}
              {alert.resolutionStatus === RfidGateResolutionStatus.Open && <Button type="button" size="sm" variant="outline" onClick={() => onAcknowledge(alert)} className="gap-1.5 rounded-lg"><BellOff className="size-4" />Tiếp nhận</Button>}
              <Button type="button" size="sm" variant="destructive" onClick={() => onResolve(alert)} className="gap-1.5 rounded-lg"><CheckCircle2 className="size-4" />Xử lý cảnh báo</Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
