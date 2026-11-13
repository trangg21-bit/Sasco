import { FormDialog } from "@/components/common";
import { useCreateProduct, useProductCategoryOptions, useUpdateProduct } from "@/hooks/product.hooks";
import { CategoryKind } from "@/types/category.types";
import type { Product } from "@/types/product.types";
import { createProductFormConfig, editProductFormConfig, toProductInput, toUpdateProductInput } from "../product.form";

/** Nhóm hàng hóa và đơn vị tính đang dùng; chỉ tải khi hộp thoại mở. */
function useCategories(enabled: boolean) {
  const groups = useProductCategoryOptions(CategoryKind.ProductGroups, enabled).data ?? [];
  const units = useProductCategoryOptions(CategoryKind.Units, enabled).data ?? [];
  return { groups, units };
}

/** Thêm sản phẩm bằng tay (tùy chọn tạo luôn SKU từ đặc tính). */
export function CreateProductDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const create = useCreateProduct(() => { onOpenChange(false); onDone(); });
  const categories = useCategories(open);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} width="xl" saving={create.isPending}
      config={createProductFormConfig(categories)} onSubmit={(v) => create.mutate(toProductInput(v))} />
  );
}

/** Sửa thông tin một sản phẩm (`product` null = đóng). */
export function EditProductDialog({ product, onClose, onDone }: { product: Product | null; onClose: () => void; onDone: () => void }) {
  if (!product) return null;
  return <EditProductForm product={product} onClose={onClose} onDone={onDone} />;
}

function EditProductForm({ product, onClose, onDone }: { product: Product; onClose: () => void; onDone: () => void }) {
  const update = useUpdateProduct(product, () => { onClose(); onDone(); });
  const categories = useCategories(true);
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} width="xl" saving={update.isPending}
      config={editProductFormConfig(product, categories)} onSubmit={(v) => update.mutate(toUpdateProductInput(v))} />
  );
}
