import { useRef, useState } from "react";
import { CheckCircle2, PauseCircle, Pencil, Trash2, Package, CircleDollarSign } from "lucide-react";
import { ConfirmDialog, SubHeader, type CommonTableHandle, type FilterValues, type RowAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { useDeleteSku, useSetSkuActive, useSkuProducts } from "@/hooks/sku.hooks";
import { Permission } from "@/lib/admin-api";
import type { Sku } from "@/types/sku.types";
import { EditPriceDialog, EditSkuDialog } from "./components/SkuDialogs";
import { SkuFilter } from "./components/SkuFilter";
import { SkuTable } from "./components/SkuTable";

/** Màn hình Quản lý SKU: xem / sửa / ngưng dùng / xóa SKU (SKU được tự động sinh khi tạo sản phẩm). */
export function SkuPage() {
  const auth = useAuth();
  const canRead = auth.can(Permission.SkusRead, Permission.SkusWrite);
  const canWrite = auth.can(Permission.SkusWrite);

  const table = useRef<CommonTableHandle<Sku>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [editing, setEditing] = useState<Sku | null>(null);
  const [pricing, setPricing] = useState<Sku | null>(null);
  const [deleting, setDeleting] = useState<Sku | null>(null);
  const products = useSkuProducts(canRead).data;

  const refresh = () => table.current?.reloadCurrentPage();
  const setActive = useSetSkuActive(refresh);
  const remove = useDeleteSku(refresh);

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem SKU.</p></Panel>;

  const rowActions: RowAction<Sku>[] = canWrite ? [
    { key: "price", label: "Cấu hình giá", icon: <CircleDollarSign />, onClick: setPricing },
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, onClick: setEditing },
    { key: "deactivate", label: "Ngưng dùng", icon: <PauseCircle />, hide: (s) => !s.active, onClick: (s) => setActive.mutate({ sku: s, active: false }) },
    { key: "activate", label: "Kích hoạt", icon: <CheckCircle2 />, hide: (s) => s.active, onClick: (s) => setActive.mutate({ sku: s, active: true }) },
    { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "destructive", onClick: setDeleting },
  ] : [];

  return (
    <>
      <SubHeader
        title="Quản lý SKU"
        description="Tạo, tra cứu, quản lý và cập nhật thông tin SKU của các sản phẩm."
        icon={<Package className="size-5.5 text-white" />}
        actions={[]}
      />
      <Panel>
        <SkuFilter products={products ?? []} onSearch={setFilters} />
        <SkuTable tableRef={table} params={filters} actions={rowActions} />
      </Panel>

      <EditSkuDialog sku={editing} onClose={() => setEditing(null)} onDone={refresh} />
      <EditPriceDialog sku={pricing} onClose={() => setPricing(null)} onDone={refresh} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive confirmLabel="Xóa SKU"
        title={`Xóa SKU ${deleting?.code}?`}
        description="SKU đã có RFID, phiếu nhập hoặc tồn kho không xóa được, chỉ có thể ngưng dùng."
        onConfirm={() => remove.mutate(deleting!.id)} />
    </>
  );
}
