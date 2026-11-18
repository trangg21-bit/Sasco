import { useState, useEffect } from "react";
import { FormDialog } from "@/components/common";
import { useGenerateSkus, useSkuCategoryOptions, useUpdateSku } from "@/hooks/sku.hooks";
import { CategoryKind } from "@/types/category.types";
import type { Sku } from "@/types/sku.types";
import { editSkuFormConfig, generateSkuFormConfig, toGenerateSkuInput, toUpdateSkuInput } from "../sku.form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { skuService } from "@/services/sku.service";
import { toast } from "sonner";

/** Tạo sản phẩm và tự động sinh SKU từ đặc tính. */
export function GenerateSkuDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const generate = useGenerateSkus(() => { onOpenChange(false); onDone(); });
  const groups = useSkuCategoryOptions(CategoryKind.ProductGroups, open).data;
  const units = useSkuCategoryOptions(CategoryKind.Units, open).data;
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} saving={generate.isPending}
      config={generateSkuFormConfig({ groups: groups ?? [], units: units ?? [] })} onSubmit={(v) => generate.mutate(toGenerateSkuInput(v))} />
  );
}

/** Sửa tên, mã vạch, trạng thái của một SKU (`sku` null = đóng). */
export function EditSkuDialog({ sku, onClose, onDone }: { sku: Sku | null; onClose: () => void; onDone: () => void }) {
  if (!sku) return null;
  return <EditSkuForm sku={sku} onClose={onClose} onDone={onDone} />;
}

function EditSkuForm({ sku, onClose, onDone }: { sku: Sku; onClose: () => void; onDone: () => void }) {
  const update = useUpdateSku(sku, () => { onClose(); onDone(); });
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} saving={update.isPending}
      config={editSkuFormConfig(sku)} onSubmit={(v) => update.mutate(toUpdateSkuInput(v))} />
  );
}

/** Cấu hình giá nhập và giá bán VND cho SKU */
export function EditPriceDialog({ sku, onClose, onDone }: { sku: Sku | null; onClose: () => void; onDone: () => void }) {
  const [costPriceVal, setCostPriceVal] = useState<string>("");
  const [priceVal, setPriceVal] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (sku) {
      setCostPriceVal(sku.costPrice != null ? String(sku.costPrice) : "");
      setPriceVal(sku.price != null ? String(sku.price) : "");
    }
  }, [sku]);

  if (!sku) return null;

  const costNum = costPriceVal.trim() !== "" ? Number(costPriceVal.trim()) : null;
  const priceNum = priceVal.trim() !== "" ? Number(priceVal.trim()) : null;

  const hasMargin =
    costNum !== null &&
    priceNum !== null &&
    !Number.isNaN(costNum) &&
    !Number.isNaN(priceNum) &&
    priceNum > 0;
  const marginAmount = hasMargin ? priceNum - costNum : null;
  const marginPercent = hasMargin && priceNum > 0 ? ((priceNum - costNum) / priceNum) * 100 : null;

  const handleSave = async (payload: { costPrice: number | null; price: number | null }) => {
    setSaving(true);
    try {
      await skuService.updatePrice(sku.id, payload);
      toast.success("Cập nhật giá SKU thành công");
      onDone();
      onClose();
    } catch (e: any) {
      toast.error(e.message ?? "Không thể lưu giá SKU");
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let costPrice: number | null = null;
    const cleanCost = costPriceVal.trim();
    if (cleanCost) {
      const num = Number(cleanCost);
      if (!Number.isInteger(num) || num < 0) {
        toast.error("Giá nhập phải là số nguyên không âm (≥ 0)");
        return;
      }
      costPrice = num;
    }

    let price: number | null = null;
    const cleanPrice = priceVal.trim();
    if (cleanPrice) {
      const num = Number(cleanPrice);
      if (!Number.isInteger(num) || num <= 0) {
        toast.error("Giá bán phải là số nguyên dương lớn hơn 0");
        return;
      }
      price = num;
    }

    handleSave({ costPrice, price });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cấu hình giá SKU</DialogTitle>
          <DialogDescription>
            {sku.code} · {sku.name}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="sku-cost-price-input">Giá nhập (VND)</Label>
            <Input
              id="sku-cost-price-input"
              type="number"
              min={0}
              step={1}
              placeholder="VD: 180000"
              value={costPriceVal}
              onChange={(e) => setCostPriceVal(e.target.value)}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Giá nhập (giá vốn) mua vào của sản phẩm theo VND. Bỏ trống nếu chưa có giá nhập.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="sku-price-input">Giá bán (VND)</Label>
            <Input
              id="sku-price-input"
              type="number"
              min={1}
              step={1}
              placeholder="VD: 250000"
              value={priceVal}
              onChange={(e) => setPriceVal(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Giá niêm yết bán tại quầy POS. Nếu để trống, SKU sẽ không có giá bán và bị từ chối bán tại POS.
            </p>
          </div>

          {hasMargin && marginAmount !== null && marginPercent !== null && (
            <div className={`rounded-lg border p-3 text-xs ${marginAmount >= 0 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
              <div className="flex justify-between font-medium">
                <span>Chênh lệch (Lợi nhuận gộp):</span>
                <span>{new Intl.NumberFormat("vi-VN").format(marginAmount)} ₫</span>
              </div>
              <div className="flex justify-between text-muted-foreground mt-0.5">
                <span>Tỷ suất lợi nhuận:</span>
                <span className="font-semibold">{marginPercent.toFixed(1)}%</span>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            {(sku.price != null || sku.costPrice != null) && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive hover:bg-destructive/10 mr-auto"
                disabled={saving}
                onClick={() => handleSave({ costPrice: null, price: null })}
              >
                Xóa toàn bộ giá
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
