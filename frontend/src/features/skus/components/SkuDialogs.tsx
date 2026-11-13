import { FormDialog } from "@/components/common";
import { useGenerateSkus, useSkuCategoryOptions, useUpdateSku } from "@/hooks/sku.hooks";
import { CategoryKind } from "@/types/category.types";
import type { Sku } from "@/types/sku.types";
import { editSkuFormConfig, generateSkuFormConfig, toGenerateSkuInput, toUpdateSkuInput } from "../sku.form";

/** Tạo sản phẩm và tự động sinh SKU từ đặc tính. */
export function GenerateSkuDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const generate = useGenerateSkus(() => { onOpenChange(false); onDone(); });
  const groups = useSkuCategoryOptions(CategoryKind.ProductGroups, open).data;
  const units = useSkuCategoryOptions(CategoryKind.Units, open).data;
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} width="xl" saving={generate.isPending}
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
    <FormDialog open onOpenChange={(o) => !o && onClose()} width="md" saving={update.isPending}
      config={editSkuFormConfig(sku)} onSubmit={(v) => update.mutate(toUpdateSkuInput(v))} />
  );
}
