import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDollarSign, PauseCircle, Pencil, Search, Trash2, X } from "lucide-react";
import { CommonTable, ConfirmDialog, type RowAction, type TableColumn } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductQueryKey } from "@/constants/product.constants";
import { SkuQueryKey } from "@/constants/sku.constants";
import { activeLabel } from "@/constants/status.constants";
import { EditPriceDialog, EditSkuDialog } from "@/features/skus/components/SkuDialogs";
import { useDeleteSku, useSetSkuActive } from "@/hooks/sku.hooks";
import { Permission } from "@/lib/admin-api";
import { keyOf } from "@/lib/typed-key";
import type { Product } from "@/types/product.types";
import type { Sku } from "@/types/sku.types";

const key = keyOf<Sku>();

const describeAttributes = (attributes?: Record<string, string>) =>
  attributes && Object.keys(attributes).length > 0
    ? Object.entries(attributes).map(([k, v]) => `${k}: ${v}`).join(", ")
    : "—";

interface ProductSkuManagerProps {
  product: Product;
  onRefresh?: () => void;
}

/** Quản lý SKU trực tiếp trong tab SKU của chi tiết sản phẩm. */
export function ProductSkuManager({ product, onRefresh }: ProductSkuManagerProps) {
  const auth = useAuth();
  const canWrite = auth.can(Permission.SkusWrite, Permission.ProductsWrite);
  const client = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [editing, setEditing] = useState<Sku | null>(null);
  const [pricing, setPricing] = useState<Sku | null>(null);
  const [deleting, setDeleting] = useState<Sku | null>(null);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: [ProductQueryKey.Detail] });
    void client.invalidateQueries({ queryKey: [ProductQueryKey.Summary] });
    void client.invalidateQueries({ queryKey: [ProductQueryKey.List] });
    void client.invalidateQueries({ queryKey: [SkuQueryKey.Products] });
    void client.invalidateQueries({ queryKey: [SkuQueryKey.Options] });
    onRefresh?.();
  };

  const setActive = useSetSkuActive(refresh);
  const remove = useDeleteSku(refresh);

  const skus: Sku[] = useMemo(() => {
    return (product.skus ?? []).map((s) => ({
      id: s.id,
      productId: product.id,
      productCode: product.code,
      productName: product.name,
      unit: product.unitName,
      productTypeName: product.productTypeName,
      productGroupName: product.productGroupName,
      code: s.code,
      name: s.name,
      attributes: s.attributes,
      barcode: s.barcode,
      active: s.active,
      price: s.price,
      costPrice: s.costPrice,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    }));
  }, [product]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skus.filter((s) => {
      if (statusFilter === "active" && !s.active) return false;
      if (statusFilter === "inactive" && s.active) return false;
      if (!q) return true;
      const codeMatch = s.code.toLowerCase().includes(q);
      const nameMatch = s.name.toLowerCase().includes(q);
      const barcodeMatch = s.barcode ? s.barcode.toLowerCase().includes(q) : false;
      const attrMatch = Object.values(s.attributes).some((v) => v.toLowerCase().includes(q));
      return codeMatch || nameMatch || barcodeMatch || attrMatch;
    });
  }, [skus, search, statusFilter]);

  const rowActions: RowAction<Sku>[] = canWrite
    ? [
        { key: "price", label: "Cấu hình giá", icon: <CircleDollarSign />, onClick: setPricing },
        { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, onClick: setEditing },
        {
          key: "deactivate",
          label: "Ngưng dùng",
          icon: <PauseCircle />,
          hide: (s) => !s.active,
          onClick: (s) => setActive.mutate({ sku: s, active: false }),
        },
        {
          key: "activate",
          label: "Kích hoạt",
          icon: <CheckCircle2 />,
          hide: (s) => s.active,
          onClick: (s) => setActive.mutate({ sku: s, active: true }),
        },
        {
          key: "delete",
          label: "Xóa",
          icon: <Trash2 />,
          variant: "destructive",
          onClick: setDeleting,
        },
      ]
    : [];

  const columns: TableColumn<Sku>[] = [
    { key: key("code"), title: "Mã SKU", primary: true, allowCopy: true },
    { key: key("name"), title: "Tên SKU", maxLength: 35 },
    { key: key("productName"), title: "Sản phẩm", maxLength: 30, render: () => product.name },
    {
      key: key("productGroupName"),
      title: "Nhóm hàng hóa",
      sortable: false,
      render: () => product.productGroupName ?? "—",
    },
    {
      key: key("attributes"),
      title: "Đặc tính",
      sortable: false,
      render: (s) => describeAttributes(s.attributes),
    },
    { key: key("unit"), title: "ĐVT", sortable: false, render: () => product.unitName },
    {
      key: key("barcode"),
      title: "Mã vạch",
      allowCopy: true,
      render: (s) =>
        s.barcode ? (
          <span className="font-mono text-xs">{s.barcode}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: key("costPrice"),
      title: "Giá nhập (VND)",
      align: "right",
      render: (s) =>
        s.costPrice != null ? (
          <span className="font-semibold text-slate-700">
            {new Intl.NumberFormat("vi-VN").format(s.costPrice)} ₫
          </span>
        ) : (
          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-500">
            Chưa có giá
          </span>
        ),
    },
    {
      key: key("price"),
      title: "Giá bán (VND)",
      align: "right",
      render: (s) =>
        s.price != null ? (
          <span className="font-semibold text-emerald-700">
            {new Intl.NumberFormat("vi-VN").format(s.price)} ₫
          </span>
        ) : (
          <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
            Chưa có giá
          </span>
        ),
    },
    {
      key: key("active"),
      title: "Trạng thái",
      render: (s) => (
        <StatusBadge status={activeLabel(s.active)} tone={s.active ? "success" : "neutral"} />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {/* Thanh công cụ tìm kiếm và lọc trạng thái SKU */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Tìm theo mã SKU, tên, mã vạch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8.5 pr-8 h-8.5 text-xs bg-card"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Select
            value={statusFilter}
            onValueChange={(v: "all" | "active" | "inactive") => setStatusFilter(v)}
          >
            <SelectTrigger className="w-[145px] h-8.5 text-xs bg-card">
              <SelectValue placeholder="Trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value="active">Đang dùng</SelectItem>
              <SelectItem value="inactive">Ngưng dùng</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-1.5 self-end sm:self-center">
          <span>
            Hiển thị <span className="font-semibold text-foreground">{filtered.length}</span> /{" "}
            {skus.length} SKU
          </span>
        </div>
      </div>

      {/* Bảng danh sách SKU đầy đủ chức năng */}
      <div className="rounded-xl border border-border/80 overflow-hidden bg-card">
        <CommonTable<Sku>
          columns={columns}
          data={filtered}
          actions={rowActions}
          enablePaging={filtered.length > 8}
          pageSize={8}
          minHeight={0}
          maxHeight={380}
          minWidth={1050}
          emptyText={search || statusFilter !== "all" ? "Không tìm thấy SKU nào phù hợp." : "Sản phẩm chưa có SKU nào."}
        />
      </div>

      {/* Hộp thoại chỉnh sửa thông tin & cấu hình giá SKU */}
      <EditSkuDialog sku={editing} onClose={() => setEditing(null)} onDone={refresh} />
      <EditPriceDialog sku={pricing} onClose={() => setPricing(null)} onDone={refresh} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        confirmLabel="Xóa SKU"
        title={`Xóa SKU ${deleting?.code}?`}
        description="SKU đã có RFID, phiếu nhập hoặc tồn kho không xóa được, chỉ có thể ngưng dùng."
        onConfirm={() => remove.mutate(deleting!.id)}
      />
    </div>
  );
}

