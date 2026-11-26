import { useState } from "react";
import { LayoutGrid, Store, Warehouse } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/common";
import { WarehouseType } from "@/lib/admin-api";
import { useWorkspace } from "./workspace";

export function WorkspaceSelector() {
  const { currentWarehouse, warehouses, leaveWorkspace, loading, saving, lockReason } = useWorkspace();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!loading && warehouses.length === 0) return null;

  const isStore = currentWarehouse?.type === WarehouseType.Store;

  return (
    <>
      <div className="flex items-center gap-1.5 min-w-0">
        <div
          aria-label="Kho/cửa hàng làm việc"
          title={
            lockReason ||
            (currentWarehouse
              ? `${currentWarehouse.code} · ${currentWarehouse.name}`
              : "Kho/cửa hàng đang làm việc")
          }
          className="flex h-9 max-w-[min(32vw,300px)] min-w-0 items-center gap-2 rounded-full border border-border/70 bg-background px-3.5 text-xs font-semibold text-foreground shadow-2xs"
        >
          {isStore ? (
            <Store className="size-4 shrink-0 text-primary" />
          ) : (
            <Warehouse className="size-4 shrink-0 text-primary" />
          )}
          <span className="truncate">
            {loading ? "Đang tải…" : (currentWarehouse?.name ?? "Chưa chọn kho/cửa hàng")}
          </span>
        </div>

        {!loading && warehouses.length > 1 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={saving || !!lockReason}
                onClick={() => setConfirmOpen(true)}
                aria-label="Đổi cửa hàng / kho làm việc"
                className="grid size-9 shrink-0 place-items-center rounded-full border border-border/70 bg-background text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
              >
                <LayoutGrid className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p className="text-xs">{lockReason || "Đổi cửa hàng / kho làm việc"}</p>
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Đổi kho/cửa hàng làm việc?"
        description="Bạn sẽ quay về màn hình chọn cửa hàng / kho để chọn điểm làm việc mới. Hãy lưu các thay đổi trước khi chuyển."
        confirmLabel="Đổi kho/cửa hàng"
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          setConfirmOpen(false);
          leaveWorkspace();
        }}
      />
    </>
  );
}
