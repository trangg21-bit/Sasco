import { useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  api,
  ApiRoute,
  RfidGateAlertView,
  RfidGateResolutionAction,
  RfidGateResolutionStatus,
} from "@/lib/admin-api";
import { RESOLUTION_ACTION_LABEL } from "../types";

export function ResolveAlertDialog({
  alert,
  open,
  onOpenChange,
  onResolved,
}: {
  alert: RfidGateAlertView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onResolved: (updated: RfidGateAlertView) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [action, setAction] = useState<RfidGateResolutionAction>(
    RfidGateResolutionAction.Recovered,
  );
  const [note, setNote] = useState("");

  if (!alert) return null;

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const updated = await api<RfidGateAlertView>(
        `${ApiRoute.RfidGateAlerts}/${alert!.id}`,
        "PATCH",
        {
          resolutionStatus: RfidGateResolutionStatus.Resolved,
          resolutionAction: action,
          resolutionNote: note.trim(),
        },
      );
      toast.success("Đã ghi nhận kết quả xử lý cảnh báo cổng.");
      onResolved(updated);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể lưu kết quả xử lý cảnh báo.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="size-5" />
            Xử lý cảnh báo cổng an ninh
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2 text-sm">
          <div className="rounded-xl border border-border/80 bg-muted/40 p-3 space-y-1">
            <div className="flex justify-between font-semibold">
              <span>{alert.productName || alert.skuName || alert.epc}</span>
              <span className="font-mono text-xs text-muted-foreground">{alert.epc}</span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Cổng: {alert.gateName}</span>
              <span>Lượt đọc: {alert.readCount}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Kết quả xử lý <span className="text-destructive">*</span>
            </label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as RfidGateResolutionAction)}
              className="w-full rounded-xl border border-input bg-card px-3 py-2 text-sm shadow-xs focus:border-primary focus:outline-none"
            >
              {Object.entries(RESOLUTION_ACTION_LABEL).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Ghi chú xử lý / Biên bản
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú chi tiết kết quả xác minh tại hiện trường..."
              className="w-full rounded-xl border border-input bg-card px-3 py-2 text-sm shadow-xs focus:border-primary focus:outline-none resize-none"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Đóng
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="gap-1.5 bg-primary text-primary-foreground"
          >
            <CheckCircle2 className="size-4" />
            {submitting ? "Đang lưu..." : "Xác nhận đóng cảnh báo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
