import { FormDialog } from "@/components/common";
import { useSaveCategory } from "@/hooks/category.hooks";
import type { Category, CategoryKind, CategoryOption } from "@/types/category.types";
import { categoryFormConfig, toCategoryInput } from "../category.form";

/** Hộp thoại thêm mới (`mode` là `"create"`) hoặc sửa một mục danh mục; `null` = đóng. */
export function CategoryFormDialog({ kind, mode, typeOptions, onClose, onDone }: {
  kind: CategoryKind;
  mode: Category | "create" | null;
  typeOptions: CategoryOption[];
  onClose: () => void;
  onDone: () => void;
}) {
  const category = mode === "create" ? null : mode;
  const save = useSaveCategory(kind, category, () => { onClose(); onDone(); });
  if (mode === null) return null;
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} width="lg" saving={save.isPending}
      config={categoryFormConfig(kind, category, typeOptions)} onSubmit={(v) => save.mutate(toCategoryInput(kind, v, category !== null))} />
  );
}
