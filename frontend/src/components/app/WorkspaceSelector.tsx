import { useState } from "react";
import { Warehouse } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/common";
import { WorkspaceScope } from "@/constants/warehouse.constants";
import { useWorkspace } from "./workspace";

export function WorkspaceSelector() {
  const { warehouse, warehouses, setWarehouse, loading, saving, lockReason } = useWorkspace();
  const [pending, setPending] = useState<string | null>(null);
  if (!loading && warehouses.length === 0) return null;
  return <>
    <div title={lockReason || "Kho/cửa hàng đang làm việc"} className="min-w-0">
      <Select
        value={warehouse === WorkspaceScope.Unselected ? "" : warehouse}
        disabled={loading || saving || warehouses.length < 2 || !!lockReason}
        onValueChange={value => {
          if (value === warehouse) return;
          if (warehouse === WorkspaceScope.Unselected) setWarehouse(value);
          else setPending(value);
        }}
      >
        <SelectTrigger aria-label="Kho/cửa hàng làm việc" className="h-9 w-[min(30vw,300px)] min-w-36 bg-background text-xs">
          <Warehouse className="mr-1 size-4 shrink-0 text-muted-foreground" />
          <SelectValue placeholder={loading ? "Đang tải…" : "Chọn kho/cửa hàng"} />
        </SelectTrigger>
        <SelectContent>
          {warehouses.map(w => <SelectItem key={w.id} value={w.id}>{w.code} · {w.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    <ConfirmDialog
      open={pending !== null}
      title="Đổi kho/cửa hàng làm việc?"
      description="Trang hiện tại sẽ được tải lại theo kho/cửa hàng mới. Hãy lưu các thay đổi trước khi chuyển."
      confirmLabel="Đổi kho/cửa hàng"
      onOpenChange={open => { if (!open) setPending(null); }}
      onConfirm={() => { if (pending) setWarehouse(pending); setPending(null); }}
    />
  </>;
}
