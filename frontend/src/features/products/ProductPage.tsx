import { useRef, useState } from "react";
import { CheckCircle2, Eye, FileSpreadsheet, FileUp, PauseCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, SubHeader, type CommonTableHandle, type FilterValues, type RowAction, type ViewAction } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { useDeleteProduct, useExportProducts, useProductCategoryOptions, useProductSummary, useSetProductStatus } from "@/hooks/product.hooks";
import { useRecordNavigation } from "@/hooks/use-record-navigation";
import { Permission } from "@/lib/admin-api";
import { toProductFilterParams } from "@/services/product.service";
import { CategoryKind } from "@/types/category.types";
import { ProductStatus, type Product } from "@/types/product.types";
import { CreateProductDialog, EditProductDialog } from "./components/ProductDialogs";
import { ProductDetail } from "./components/ProductDetail";
import { ProductFilter } from "./components/ProductFilter";
import { ProductImportDialog } from "./components/ProductImportDialog";
import { ProductKpis } from "./components/ProductKpis";
import { ProductTable } from "./components/ProductTable";

const isActive = (p: Product) => p.status === ProductStatus.Active;

/** Màn hình Quản lý sản phẩm: thẻ số liệu, lọc, danh sách, chi tiết kèm SKU, thêm / import / sửa / đổi trạng thái / xóa / xuất Excel. */
export function ProductPage() {
  const auth = useAuth();
  const canRead = auth.can(Permission.ProductsRead, Permission.ProductsWrite);
  const canWrite = auth.can(Permission.ProductsWrite);

  const table = useRef<CommonTableHandle<Product>>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const [rows, setRows] = useState<Product[]>([]);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [discontinuing, setDiscontinuing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const detail = useRecordNavigation(rows);

  const params = toProductFilterParams(filters);
  const summary = useProductSummary(params, canRead).data;
  const types = useProductCategoryOptions(CategoryKind.ProductTypes, canRead).data ?? [];
  const groups = useProductCategoryOptions(CategoryKind.ProductGroups, canRead).data ?? [];
  const units = useProductCategoryOptions(CategoryKind.Units, canRead).data ?? [];

  const refresh = () => table.current?.reloadCurrentPage();
  const setStatus = useSetProductStatus(refresh);
  const remove = useDeleteProduct(() => { detail.close(); refresh(); });
  const exportList = useExportProducts();

  if (!canRead) return <Panel><p className="px-5 py-12 text-center text-sm text-muted-foreground">Bạn chưa được cấp quyền xem sản phẩm.</p></Panel>;

  const activate = (p: Product) => setStatus.mutate({ product: p, status: ProductStatus.Active });
  const t = detail.active;

  const rowActions: RowAction<Product>[] = [
    { key: "view", label: "Xem chi tiết", icon: <Eye />, onClick: detail.open },
    ...(canWrite ? [
      { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, onClick: setEditing },
      { key: "discontinue", label: "Ngừng bán", icon: <PauseCircle />, hide: (p: Product) => !isActive(p), onClick: setDiscontinuing },
      { key: "activate", label: "Kích hoạt", icon: <CheckCircle2 />, hide: isActive, onClick: activate },
      { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "destructive" as const, onClick: setDeleting },
    ] : []),
  ];

  const detailActions: ViewAction[] = canWrite && t ? [
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, variant: "outline", onClick: () => { setEditing(t); detail.close(); } },
    { key: "discontinue", label: "Ngừng bán", icon: <PauseCircle />, variant: "outline", hide: () => !isActive(t), onClick: () => { setDiscontinuing(t); detail.close(); } },
    { key: "activate", label: "Kích hoạt", icon: <CheckCircle2 />, hide: () => isActive(t), onClick: () => { activate(t); detail.close(); } },
  ] : [];

  return (
    <>
      <SubHeader title="Quản lý sản phẩm" description="Danh sách sản phẩm, đặc tính và các SKU được sinh ra từ sản phẩm."
        actions={[
          { label: "Xuất Excel", icon: <FileSpreadsheet />, variant: "outline", disabled: () => exportList.isPending, onClick: () => exportList.mutate(params) },
          ...(canWrite ? [
            { label: "Import", icon: <FileUp />, variant: "outline" as const, onClick: () => setImporting(true) },
            { label: "Thêm sản phẩm", icon: <Plus />, onClick: () => setCreating(true) },
          ] : []),
        ]} />
      <ProductKpis summary={summary} />
      <Panel>
        <ProductFilter types={types} groups={groups} units={units} onSearch={setFilters} />
        <ProductTable tableRef={table} params={filters} actions={rowActions} onRowClick={detail.open} onLoaded={setRows} />
      </Panel>

      <ProductDetail product={t} onClose={detail.close} actions={detailActions} navigation={detail.navigation} />
      <CreateProductDialog open={creating} onOpenChange={setCreating} onDone={refresh} />
      <ProductImportDialog open={importing} onOpenChange={setImporting} onDone={refresh} />
      <EditProductDialog product={editing} onClose={() => setEditing(null)} onDone={refresh} />
      <ConfirmDialog open={!!discontinuing} onOpenChange={(o) => !o && setDiscontinuing(null)} confirmLabel="Ngừng bán"
        title={`Ngừng bán sản phẩm ${discontinuing?.code}?`}
        description="Các SKU của sản phẩm cũng bị ngưng dùng. Kích hoạt lại sản phẩm không tự kích hoạt lại các SKU."
        onConfirm={() => setStatus.mutate({ product: discontinuing!, status: ProductStatus.Discontinued })} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive confirmLabel="Xóa sản phẩm"
        title={`Xóa sản phẩm ${deleting?.code}?`}
        description="Sản phẩm có SKU đã dùng cho RFID, phiếu nhập hoặc tồn kho không xóa được, chỉ có thể ngừng bán."
        onConfirm={() => remove.mutate(deleting!.id)} />
    </>
  );
}
