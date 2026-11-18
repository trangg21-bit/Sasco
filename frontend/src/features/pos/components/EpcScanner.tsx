import { useState } from "react";
import { ScanLine, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/app/PageHeader";
import type { SalesOrderView } from "@/lib/admin-api";

interface EpcScannerProps {
  order: SalesOrderView;
  loading: boolean;
  onScan: (epcs: string[]) => void;
}

export function EpcScanner({ order, loading, onScan }: EpcScannerProps) {
  const [text, setText] = useState("");

  const handleScan = () => {
    const list = text
      .split(/[\r\n,\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0);
    if (list.length === 0) return;
    onScan(list);
    setText("");
  };

  const isOrderEditable = order.status === "draft" || order.status === "pending_payment";

  return (
    <Panel
      title="Quét sản phẩm"
      action={
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground font-mono">
          <ScanLine className="size-3.5" /> Tự lọc mã trùng
        </span>
      }
    >
      <div className="p-4 space-y-3">
        {isOrderEditable ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Textarea
                placeholder="Quét hoặc nhập mã RFID. Nếu có nhiều mã, hãy xuống dòng hoặc ngăn cách bằng dấu phẩy."
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="font-mono text-xs h-20 uppercase resize-none"
                disabled={loading}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground">
                {text.trim() ? (
                  <span>
                    Đã nhận diện: <strong className="text-foreground">{text.split(/[\r\n,\s]+/).filter(Boolean).length}</strong> mã
                  </span>
                ) : (
                  <span>Đưa sản phẩm đến gần đầu đọc RFID để quét.</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {text && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setText("")} className="h-8 text-xs">
                    <Trash2 className="size-3 mr-1" /> Xóa
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={handleScan}
                  disabled={loading || !text.trim()}
                  className="h-8 text-xs"
                >
                  {loading ? "Đang quét..." : "Quét sản phẩm"}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-muted-foreground text-center">
            Đơn đã thanh toán hoặc đã hủy nên không thể thêm sản phẩm.
          </div>
        )}
      </div>
    </Panel>
  );
}
