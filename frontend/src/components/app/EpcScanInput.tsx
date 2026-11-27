import { useEffect, useRef, useState } from "react";
import { Radio } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGateMonitoring } from "@/features/rfid-gate/gate-monitoring-context";
import { getErrorMessage } from "@/lib/admin-api";

/** Một chủ sở hữu cổng Serial; chỉ chuyển EPC cho màn nhận hàng khi người dùng bật chế độ quét. */
export function EpcScanInput({
  onScan,
  disabled = false,
  autoScan = false,
  hideControls = false,
}: {
  onScan: (epc: string) => Promise<unknown>;
  disabled?: boolean;
  autoScan?: boolean;
  hideControls?: boolean;
}) {
  const device = useGateMonitoring();
  const [scanning, setScanning] = useState(autoScan);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const handler = useRef(onScan);
  handler.current = onScan;
  const queue = useRef(Promise.resolve());
  const pending = useRef(new Set<string>());
  const accepted = useRef(new Set<string>());
  const failed = useRef(new Map<string, number>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const enqueue = (raw: string) => {
    const epc = raw.trim().toUpperCase();
    if (
      !epc ||
      disabled ||
      accepted.current.has(epc) ||
      pending.current.has(epc) ||
      Date.now() - (failed.current.get(epc) ?? 0) < 3000
    )
      return;
    const submit = handler.current;
    pending.current.add(epc);
    setBusy(true);
    queue.current = queue.current
      .then(async () => {
        if (!mounted.current) return;
        try {
          await submit(epc);
          accepted.current.add(epc);
        } catch (e) {
          failed.current.set(epc, Date.now());
          toast.error(getErrorMessage(e));
        }
      })
      .finally(() => {
        pending.current.delete(epc);
        if (mounted.current) setBusy(pending.current.size > 0);
      });
  };
  const scanRef = useRef(enqueue);
  scanRef.current = enqueue;
  const captureEnabled = scanning && (autoScan || !disabled);
  useEffect(() => {
    if (!captureEnabled) return;
    try {
      return device.captureEpcs((report) => scanRef.current(report.epc));
    } catch (error) {
      setScanning(false);
      toast.error(getErrorMessage(error));
      return undefined;
    }
  }, [captureEnabled, device.captureEpcs]);
  if (hideControls) return null;
  return (
    <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {autoScan && (
          <span
            role="status"
            className="flex items-center gap-2 text-sm font-semibold text-primary"
          >
            <Radio
              className={
                scanning && device.connected && !disabled
                  ? "size-4 motion-safe:animate-pulse"
                  : "size-4"
              }
            />
            {!scanning
              ? "Đã tạm dừng"
              : disabled
                ? "Đang chuẩn bị quét…"
                : device.connected
                  ? "Đang quét tự động"
                  : "Chờ kết nối thiết bị"}
          </span>
        )}
        <Button
          type="button"
          variant={scanning ? "default" : "outline"}
          disabled={disabled}
          onClick={() => setScanning((v) => !v)}
        >
          <Radio className={scanning ? "animate-pulse" : ""} />
          {autoScan
            ? scanning
              ? "Tạm dừng"
              : "Tiếp tục quét"
            : scanning
              ? "Dừng quét EPC"
              : "Quét bằng thiết bị"}
        </Button>
        {!device.connected && (
          <Button type="button" variant="outline" disabled={disabled} onClick={device.connect}>
            Kết nối thiết bị
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          {autoScan
            ? "Đưa tem vào vùng đọc để tự thêm vào danh sách."
            : scanning
              ? "Thiết bị đang dùng để quét tại đây; tạm dừng đối chiếu cổng ra."
              : "Bật quét khi sẵn sàng đưa tem vào vùng đọc."}
        </span>
      </div>
      <div className="flex gap-2">
        <Input
          aria-label="EPC thực tế"
          placeholder="Quét hoặc nhập EPC thực tế, nhấn Enter"
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              enqueue(value);
              setValue("");
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !value.trim()}
          onClick={() => {
            enqueue(value);
            setValue("");
          }}
        >
          Ghi nhận
        </Button>
      </div>
      {busy && <p className="text-xs text-muted-foreground">Đang đối chiếu EPC…</p>}
      {device.serialError && <p className="text-xs text-destructive">{device.serialError}</p>}
    </div>
  );
}
