import { useState } from "react";
import { ChevronsUpDown, Store, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { WarehouseType } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { useWorkspace } from "./workspace";

export function WorkspaceSelector() {
  const { warehouse, currentWarehouse, warehouses, setWarehouse, loading, saving, lockReason } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(warehouse);
  const stores = warehouses.filter((w) => w.type === WarehouseType.Store);
  const depots = warehouses.filter((w) => w.type === WarehouseType.Warehouse);
  const hasBothTypes = stores.length > 0 && depots.length > 0;
  const defaultType = currentWarehouse?.type ?? (stores.length > 0 ? WarehouseType.Store : WarehouseType.Warehouse);
  const [locationType, setLocationType] = useState<string>(defaultType);

  if (!loading && warehouses.length === 0) return null;

  const isStore = currentWarehouse?.type === WarehouseType.Store;
  const visibleLocations = hasBothTypes
    ? (locationType === WarehouseType.Store ? stores : depots)
    : warehouses;
  const canSwitch = !saving && !lockReason && selected !== warehouse && visibleLocations.some((w) => w.id === selected);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (nextOpen) {
        setSelected(warehouse);
        setLocationType(defaultType);
      }
      setOpen(nextOpen);
    }}>
      {!loading && warehouses.length > 1 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <DialogTrigger asChild>
              <button
                type="button"
                disabled={saving || !!lockReason}
                aria-label="Đổi cửa hàng / kho làm việc"
                className="flex h-9 max-w-[min(32vw,300px)] min-w-0 cursor-pointer items-center gap-2 rounded-full border border-border/70 bg-background px-3.5 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
              >
                {isStore ? (
                  <Store className="size-4 shrink-0 text-primary" />
                ) : (
                  <Warehouse className="size-4 shrink-0 text-primary" />
                )}
                <span aria-label="Kho/cửa hàng làm việc" className="truncate">
                  {currentWarehouse?.name ?? "Chưa chọn kho/cửa hàng"}
                </span>
                <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </DialogTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p className="text-xs">{lockReason || "Đổi cửa hàng / kho làm việc"}</p>
          </TooltipContent>
        </Tooltip>
      ) : (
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
      )}

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đổi kho/cửa hàng làm việc</DialogTitle>
          <DialogDescription>Chọn cửa hàng hoặc kho bên dưới, sau đó chọn địa điểm muốn chuyển đến.</DialogDescription>
        </DialogHeader>
        {hasBothTypes && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/60 p-1" role="tablist" aria-label="Loại địa điểm">
            {[
              { type: WarehouseType.Store, label: `Cửa hàng (${stores.length})`, icon: Store },
              { type: WarehouseType.Warehouse, label: `Kho (${depots.length})`, icon: Warehouse },
            ].map(({ type, label, icon: Icon }) => {
              const active = locationType === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLocationType(type)}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-background text-primary shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}
        <RadioGroup
          aria-label="Kho/cửa hàng muốn chuyển đến"
          value={selected}
          onValueChange={setSelected}
          className="max-h-[50dvh] overflow-y-auto p-1"
        >
          {visibleLocations.map((location) => (
            <label key={location.id} className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 hover:bg-muted/60">
              <RadioGroupItem value={location.id} />
              <span className="min-w-0 break-words text-sm">
                {location.name} <span className="text-muted-foreground">· {location.code}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Hủy</Button></DialogClose>
          <Button disabled={!canSwitch} onClick={() => {
            setWarehouse(selected);
            setOpen(false);
          }}>
            Đổi kho/cửa hàng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
