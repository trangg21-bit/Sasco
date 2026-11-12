import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { NameCell } from "@/components/app/Avatar";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Toolbar } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { DataTable, EmptyRow, FilterSelect, SearchInput, SortableHead, TablePagination, ResetFilters, Th, toOptions, useTable } from "@/components/app/table-kit";
import { DetailSheet } from "@/components/app/DetailSheet";
import { categories, receipts, suppliers, whName, type Supplier } from "@/data/mock";
import { fmtVnd } from "@/lib/format";

export const Route = createFileRoute("/nha-cung-cap")({
  head: () => ({
    meta: [
      { title: "Nhà cung cấp · SASCO Quản lý kho" },
      { name: "description", content: "Danh sách nhà cung cấp hàng hóa và vật tư cho các kho SASCO." },
      { property: "og:title", content: "Nhà cung cấp · SASCO Quản lý kho" },
      { property: "og:description", content: "Danh sách nhà cung cấp hàng hóa và vật tư cho các kho SASCO." },
    ],
  }),
  component: SuppliersPage,
});

function SuppliersPage() {
  const [cat, setCat] = useState("all");
  const [status, setStatus] = useState("all");
  const [sel, setSel] = useState<Supplier | null>(null);
  const rows = useMemo(() => suppliers.filter((s) => (cat === "all" || s.categories === cat) && (status === "all" || s.status === status)), [cat, status]);
  const t = useTable(rows, { search: (s) => `${s.code} ${s.name} ${s.taxCode} ${s.contact}` });
  return (
    <>
      <PageHeader title="Nhà cung cấp" description="Đối tác cung ứng hàng miễn thuế, đặc sản, đồ uống và vật tư."
        actions={<Button onClick={() => toast("Biểu mẫu thêm nhà cung cấp sẽ được kết nối khi có API")}><Plus className="size-4" />Thêm nhà cung cấp</Button>} />
      <Panel>
        <Toolbar>
          <SearchInput value={t.query} onChange={t.setQuery} placeholder="Tìm tên, mã số thuế, người liên hệ" />
          <FilterSelect value={cat} onChange={setCat} options={toOptions(categories)} allLabel="Tất cả nhóm hàng" />
          <FilterSelect value={status} onChange={setStatus} options={toOptions(["Đang hợp tác", "Tạm dừng"])} allLabel="Tất cả trạng thái" className="w-44" />
          <ResetFilters onClick={() => { t.setQuery(""); setCat("all"); setStatus("all"); }} disabled={!t.query && cat==="all" && status==="all"} />
        </Toolbar>
        <DataTable>
          <thead><tr>
            <SortableHead<Supplier> label="Mã NCC" k="code" sort={t.sort} onSort={t.toggleSort} />
            <SortableHead<Supplier> label="Tên nhà cung cấp" k="name" sort={t.sort} onSort={t.toggleSort} />
            <Th>Mã số thuế</Th><Th>Người liên hệ</Th><Th>Điện thoại</Th><Th>Nhóm hàng</Th>
            <SortableHead<Supplier> label="Phiếu đang mở" k="openOrders" sort={t.sort} onSort={t.toggleSort} align="right" />
            <SortableHead<Supplier> label="Nhập gần nhất" k="lastReceipt" sort={t.sort} onSort={t.toggleSort} />
            <Th>Trạng thái</Th>
          </tr></thead>
          <tbody>
            {t.pageRows.length === 0 ? <EmptyRow colSpan={9} onReset={() => { t.setQuery(""); setCat("all"); setStatus("all"); }} /> : t.pageRows.map((s) => (
              <tr key={s.code} tabIndex={0} onClick={() => setSel(s)} onKeyDown={(e) => e.key === "Enter" && setSel(s)} className="cursor-pointer hover:bg-muted/50 focus-visible:bg-primary-soft focus-visible:outline-none">
                <td className="num font-medium text-primary">{s.code}</td><td><NameCell name={s.name} /></td><td className="num text-muted-foreground">{s.taxCode}</td>
                <td>{s.contact}</td><td className="num">{s.phone}</td><td className="text-muted-foreground">{s.categories}</td>
                <td className="num text-right">{s.openOrders}</td><td className="num text-muted-foreground">{s.lastReceipt}</td><td><StatusBadge status={s.status} /></td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        <TablePagination {...t} />
      </Panel>
      <DetailSheet open={!!sel} onOpenChange={(o) => !o && setSel(null)} title={sel?.name ?? ""} subtitle={sel?.code}
        fields={sel ? [["Mã số thuế", sel.taxCode], ["Nhóm hàng", sel.categories], ["Người liên hệ", sel.contact], ["Điện thoại", sel.phone], ["Trạng thái", <StatusBadge status={sel.status} />], ["Nhập gần nhất", sel.lastReceipt]] : []}>
        {sel && (
          <div>
            <p className="mb-2 text-sm font-semibold">Phiếu nhập gần đây</p>
            {receipts.filter((r) => r.supplier === sel.name).length === 0 ? <p className="text-sm text-muted-foreground">Chưa có phiếu nhập trong tháng.</p> : (
              <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                {receipts.filter((r) => r.supplier === sel.name).map((r) => (
                  <li key={r.code} className="flex items-center gap-3 px-3 py-2"><span className="num font-medium">{r.code}</span><span className="text-muted-foreground">{whName(r.warehouse)}</span><span className="num ml-auto">{fmtVnd(r.totalValue)}</span><StatusBadge status={r.status} /></li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DetailSheet>
    </>
  );
}
