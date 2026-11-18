import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { toast } from "sonner";
import type { FormValues, Option } from "@/components/common";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { receiptService } from "@/services/receipt.service";
import { getErrorMessage } from "@/lib/admin-api";
import { skuLabel } from "@/hooks/sku.hooks";
import { mergeImportedLines } from "../receipt.form";

/** Scanner USB kiểu bàn phím kết thúc bằng Enter; mỗi lần quét barcode tăng một món. */
export function ReceiptBarcodeScan({
  rows,
  setRows,
  onLabel,
}: {
  rows: FormValues[];
  setRows: (v: FormValues[]) => void;
  onLabel: (v: Option) => void;
}) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(0);
  const [message, setMessage] = useState("");
  const current = useRef({ rows, setRows, onLabel });
  current.current = { rows, setRows, onLabel };
  const queue = useRef(Promise.resolve());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const scan = () => {
    const barcode = value.trim();
    if (!barcode) return;
    setValue("");
    setPending((n) => n + 1);
    queue.current = queue.current.then(async () => {
      if (!mounted.current) return;
      try {
        const sku = await receiptService.skuByBarcode(barcode);
        if (!mounted.current) return;
        const next = mergeImportedLines(current.current.rows, [
          {
            skuId: sku.id,
            skuCode: sku.code,
            skuName: sku.name,
            quantity: 1,
            unitCost: null,
            lotNo: null,
            expiryDate: null,
          },
        ]);
        current.current.rows = next;
        current.current.onLabel({ value: sku.id, label: skuLabel(sku) });
        current.current.setRows(next);
        setMessage(`Đã thêm ${sku.code} · ${barcode}`);
      } catch (e) {
        if (mounted.current) {
          setMessage(getErrorMessage(e));
          toast.error(getErrorMessage(e));
        }
      } finally {
        if (mounted.current) setPending((n) => n - 1);
      }
    });
  };
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <ScanBarcode className="size-4 shrink-0 text-primary" />
        <Input
          aria-label="Quét barcode thêm SKU"
          className="h-8 w-64"
          placeholder="Quét barcode và nhấn Enter"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              scan();
            }
          }}
        />
        <Button type="button" size="sm" variant="outline" disabled={!value.trim()} onClick={scan}>
          Thêm
        </Button>
      </div>
      {(pending > 0 || message) && (
        <p aria-live="polite" className="text-xs text-muted-foreground">
          {pending > 0 ? `Đang xử lý ${pending} lượt quét…` : message}
        </p>
      )}
    </div>
  );
}
