import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, FileSpreadsheet } from "lucide-react";
import { ProductCell } from "@/components/app/Avatar";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader, Panel, Toolbar } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import {
  DataTable,
  EmptyRow,
  FilterSelect,
  SearchInput,
  SearchButton,
  SortableHead,
  TablePagination,
  ResetFilters,
  Th,
  toOptions,
  useAppliedFilters,
  useTable,
} from "@/components/app/table-kit";
import { DetailSheet } from "@/components/app/DetailSheet";
import {
  categories,
  products as seed,
  stock,
  whName,
  type Product,
  type Category,
} from "@/data/mock";
import { fmtNum, fmtVnd } from "@/lib/format";

export const Route = createFileRoute("/hang-hoa")({
  head: () => ({
    meta: [
      { title: "Hàng hóa · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Danh mục mã hàng SKU, barcode và mức tồn tối thiểu của SASCO.",
      },
      { property: "og:title", content: "Hàng hóa · SASCO Quản lý kho" },
      {
        property: "og:description",
        content: "Danh mục mã hàng SKU, barcode và mức tồn tối thiểu của SASCO.",
      },
    ],
  }),
  component: ProductsPage,
});

const units = ["Chai", "Hộp", "Thùng", "Túi", "Gói", "Cây", "Cái", "Hũ", "Thanh", "Cuộn"];

function ProductsPage() {
  const [data, setData] = useState<Product[]>(seed);
  const f = useAppliedFilters({ q: "", cat: "all", active: "all" });
  const [sel, setSel] = useState<Product | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    sku: "",
    name: "",
    category: "" as Category | "",
    unit: "",
    barcode: "",
    minStock: "",
  });
  const [tried, setTried] = useState(false);

  const rows = useMemo(
    () =>
      data.filter(
        (p) =>
          (f.applied.cat === "all" || p.category === f.applied.cat) &&
          (f.applied.active === "all" || p.active === f.applied.active),
      ),
    [data, f.applied],
  );
  const t = useTable(rows, {
    search: (p) => `${p.sku} ${p.name} ${p.barcode}`,
    initialSort: { key: "sku", dir: "asc" },
    query: f.applied.q,
  });
  const valid =
    form.sku &&
    form.name &&
    form.category &&
    form.unit &&
    Number(form.minStock) >= 0 &&
    form.minStock !== "";
  const dup = data.some((p) => p.sku.toLowerCase() === form.sku.trim().toLowerCase());

  const save = () => {
    setTried(true);
    if (!valid || dup) {
      toast.error(dup ? "Mã SKU đã tồn tại" : "Vui lòng nhập đủ các trường bắt buộc");
      return;
    }
    setData((d) => [
      {
        sku: form.sku.trim().toUpperCase(),
        name: form.name,
        category: form.category as Category,
        unit: form.unit,
        barcode: form.barcode || "—",
        minStock: Number(form.minStock),
        price: 0,
        supplier: "—",
        active: "Đang kinh doanh",
      },
      ...d,
    ]);
    toast.success("Đã thêm mã hàng mới", { description: form.name });
    setOpen(false);
    setTried(false);
    setForm({ sku: "", name: "", category: "", unit: "", barcode: "", minStock: "" });
  };
  const err = (ok: boolean) => (tried && !ok ? "border-destructive" : "");

  return (
    <>
      <PageHeader
        title="Hàng hóa"
        description={
          <>
            Danh mục <span className="num">{fmtNum(data.length)}</span> mã hàng dùng chung cho toàn
            bộ kho.
          </>
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                toast.success("Đã xuất file Excel", { description: `${t.total} mã hàng` })
              }
            >
              <FileSpreadsheet className="size-4" />
              Xuất Excel
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-4" />
              Thêm mã hàng
            </Button>
          </>
        }
      />
      <Panel>
        <Toolbar>
          <SearchInput
            value={f.draft.q}
            onChange={(v) => f.set("q", v)}
            placeholder="Tìm SKU, tên hàng, barcode"
            onEnter={f.apply}
          />
          <FilterSelect
            value={f.draft.cat}
            onChange={(v) => f.set("cat", v)}
            options={toOptions(categories)}
            allLabel="Tất cả nhóm hàng"
          />
          <FilterSelect
            value={f.draft.active}
            onChange={(v) => f.set("active", v)}
            options={toOptions(["Đang kinh doanh", "Tạm ngưng", "Ngừng kinh doanh"])}
            allLabel="Tất cả trạng thái"
          />
          <SearchButton onClick={f.apply} dirty={f.dirty} />
          <ResetFilters onClick={f.reset} disabled={!f.hasApplied} />
        </Toolbar>
        <DataTable>
          <thead>
            <tr>
              <SortableHead<Product> label="Mã SKU" k="sku" sort={t.sort} onSort={t.toggleSort} />
              <SortableHead<Product>
                label="Tên hàng"
                k="name"
                sort={t.sort}
                onSort={t.toggleSort}
              />
              <SortableHead<Product>
                label="Nhóm hàng"
                k="category"
                sort={t.sort}
                onSort={t.toggleSort}
              />
              <Th>Đơn vị tính</Th>
              <Th>Barcode</Th>
              <SortableHead<Product>
                label="Tồn tối thiểu"
                k="minStock"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <SortableHead<Product>
                label="Trạng thái kinh doanh"
                k="active"
                sort={t.sort}
                onSort={t.toggleSort}
              />
            </tr>
          </thead>
          <tbody>
            {t.pageRows.length === 0 ? (
              <EmptyRow colSpan={7} onReset={f.reset} />
            ) : (
              t.pageRows.map((p) => (
                <tr
                  key={p.sku}
                  tabIndex={0}
                  onClick={() => setSel(p)}
                  onKeyDown={(e) => e.key === "Enter" && setSel(p)}
                  className="cursor-pointer hover:bg-muted/50 focus-visible:bg-primary-soft focus-visible:outline-none"
                >
                  <td className="num font-medium text-primary">{p.sku}</td>
                  <td>
                    <ProductCell name={p.name} sku={p.sku} />
                  </td>
                  <td className="text-muted-foreground">{p.category}</td>
                  <td>{p.unit}</td>
                  <td className="num text-muted-foreground">{p.barcode}</td>
                  <td className="num text-right">{fmtNum(p.minStock)}</td>
                  <td>
                    <StatusBadge status={p.active} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
        <TablePagination {...t} />
      </Panel>

      <DetailSheet
        open={!!sel}
        onOpenChange={(o) => !o && setSel(null)}
        title={sel?.name ?? ""}
        subtitle={sel?.sku}
        fields={
          sel
            ? [
                ["Nhóm hàng", sel.category],
                ["Đơn vị tính", sel.unit],
                ["Barcode", sel.barcode],
                ["Tồn tối thiểu", fmtNum(sel.minStock)],
                ["Giá vốn", sel.price ? fmtVnd(sel.price) : "—"],
                ["Nhà cung cấp chính", sel.supplier],
                ["Trạng thái kinh doanh", <StatusBadge status={sel.active} />],
              ]
            : []
        }
      >
        {sel && (
          <div>
            <p className="mb-2 text-sm font-semibold">Tồn theo kho</p>
            {stock.filter((s) => s.sku === sel.sku).length === 0 ? (
              <p className="text-sm text-muted-foreground">Mã hàng chưa có tồn tại kho nào.</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                {stock
                  .filter((s) => s.sku === sel.sku)
                  .map((s) => (
                    <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                      <span className="flex-1">{whName(s.warehouse)}</span>
                      <span className="num font-medium">
                        {fmtNum(s.qty)} {s.unit}
                      </span>
                      <StatusBadge status={s.status} />
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </DetailSheet>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">Thêm mã hàng</DialogTitle>
            <DialogDescription>Mã hàng mới sẽ dùng được cho tất cả các kho.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Mã SKU <span className="text-destructive">*</span>
              </Label>
              <Input
                className={err(!!form.sku && !dup)}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="VD: DS-CAF-1022"
              />
              {tried && dup && <p className="text-xs text-destructive">Mã SKU đã tồn tại</p>}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Barcode</Label>
              <Input
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="13 chữ số EAN"
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Tên hàng <span className="text-destructive">*</span>
              </Label>
              <Input
                className={err(!!form.name)}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Trà sen Tây Hồ hộp 100g"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Nhóm hàng <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v as Category })}
              >
                <SelectTrigger className={err(!!form.category)}>
                  <SelectValue placeholder="Chọn nhóm" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Đơn vị tính <span className="text-destructive">*</span>
              </Label>
              <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                <SelectTrigger className={err(!!form.unit)}>
                  <SelectValue placeholder="Chọn ĐVT" />
                </SelectTrigger>
                <SelectContent>
                  {units.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Tồn tối thiểu <span className="text-destructive">*</span>
              </Label>
              <Input
                type="number"
                min={0}
                className={err(form.minStock !== "")}
                value={form.minStock}
                onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                placeholder="0"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button onClick={save}>Lưu mã hàng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
