import { useRef, useState } from "react";
import { CheckCircle2, Eye, PauseCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, SubHeader, type CommonTableHandle, type FilterValues, type RowAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { CATEGORY_TEXT } from "@/constants/category.constants";
import { useCategoryOptions, useDeleteCategory, useSetCategoryActive } from "@/hooks/category.hooks";
import { useActiveRecord } from "@/hooks/use-active-record";
import { Permission } from "@/lib/admin-api";
import { CategoryKind, type Category } from "@/types/category.types";
import { CategoryDetail } from "./components/CategoryDetail";
import { CategoryFilter } from "./components/CategoryFilter";
import { CategoryFormDialog } from "./components/CategoryFormDialog";
import { CategoryTable } from "./components/CategoryTable";

/**
 * Màn hình một danh mục (loại hàng hóa / nhóm hàng hóa / đơn vị tính): danh sách, xem, thêm, sửa, ngưng dùng, xóa.
 * Ba màn hình dùng chung component này, chỉ khác `kind`.
 */
export function CategoryPage({ kind }: { kind: CategoryKind }) {
  const text = CATEGORY_TEXT[kind];
  const auth = useAuth();
  const canRead = auth.can(Permission.CategoriesRead, Permission.CategoriesWrite);
  const canWrite = auth.can(Permission.CategoriesWrite);

  const table = useRef<CommonTableHandle<Category>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [rows, setRows] = useState<Category[]>([]);
  const [form, setForm] = useState<Category | "create" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const detail = useActiveRecord(rows);
  const needsTypes = kind === CategoryKind.ProductGroups;
  const typeOptions = useCategoryOptions(CategoryKind.ProductTypes, canRead && needsTypes).data;
  const unitOptions = useCategoryOptions(CategoryKind.Units, canRead && needsTypes).data;

  const refresh = () => table.current?.reloadCurrentPage();
  const setActive = useSetCategoryActive(kind, refresh);
  const remove = useDeleteCategory(kind, refresh);

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem danh mục.</p></Panel>;

  const rowActions: RowAction<Category>[] = [
    { key: "view", label: "Xem chi tiết", icon: <Eye />, onClick: detail.open },
    ...(canWrite ? [
      { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, onClick: setForm },
      { key: "deactivate", label: "Ngưng dùng", icon: <PauseCircle />, hide: (c: Category) => !c.active, onClick: (c: Category) => setActive.mutate({ id: c.id, active: false }) },
      { key: "activate", label: "Kích hoạt", icon: <CheckCircle2 />, hide: (c: Category) => c.active, onClick: (c: Category) => setActive.mutate({ id: c.id, active: true }) },
      { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "destructive" as const, onClick: setDeleting },
    ] : []),
  ];

  return (
    <>
      <SubHeader title={text.title} description={text.description}
        actions={canWrite ? [{ label: `Thêm ${text.singular}`, icon: <Plus />, onClick: () => setForm("create") }] : []} />
      <Panel>
        <CategoryFilter kind={kind} typeOptions={typeOptions ?? []} onSearch={setFilters} />
        <CategoryTable kind={kind} tableRef={table} params={filters} actions={rowActions} onRowClick={detail.open} onLoaded={setRows} />
      </Panel>

      <CategoryDetail kind={kind} category={detail.active} onClose={detail.close} canWrite={canWrite}
        onEdit={(c) => { setForm(c); detail.close(); }}
        onToggleActive={(c) => setActive.mutate({ id: c.id, active: !c.active })}
        onDelete={(c) => { setDeleting(c); detail.close(); }} />
      <CategoryFormDialog kind={kind} mode={form} typeOptions={typeOptions ?? []} unitOptions={unitOptions ?? []} onClose={() => setForm(null)} onDone={refresh} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive confirmLabel="Xóa"
        title={`Xóa ${text.singular} ${deleting?.code}?`}
        description={`${text.singular.charAt(0).toUpperCase()}${text.singular.slice(1)} đang được dùng không xóa được, chỉ có thể ngưng dùng.`}
        onConfirm={() => remove.mutate(deleting!.id)} />
    </>
  );
}
