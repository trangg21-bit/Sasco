import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  FileSpreadsheet,
  Boxes,
  Wallet,
  AlertTriangle,
  PackageX,
} from "lucide-react";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import { ProductCell } from "@/components/app/Avatar";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Toolbar } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import {
  DataTable,
  EmptyRow,
  FilterSelect,
  SearchInput,
  SearchButton,
  ResetFilters,
  SortableHead,
  TablePagination,
  Th,
  toOptions,
  useAppliedFilters,
  useTable,
} from "@/components/app/table-kit";
import { DetailSheet } from "@/components/app/DetailSheet";
import { VoucherDialog, type VoucherKind } from "@/components/app/VoucherDialog";
import { useWorkspace } from "@/components/app/workspace";
import {
  categories,
  productBySku,
  receipts,
  issues,
  stock,
  warehouses,
  whName,
  type StockRow,
} from "@/data/mock";
import { fmtNum, fmtVnd, fmtVndShort } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/inventory")({
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {},
  head: () => ({
    meta: [
      { title: "Tồn kho · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Tra cứu tồn kho theo kho, nhóm hàng và trạng thái tại các kho SASCO.",
      },
      { property: "og:title", content: "Tồn kho · SASCO Quản lý kho" },
      { property: "og:description", content: "Tra cứu tồn kho SASCO." },
    ],
  }),
  component: StockPage,
});

type T = StockRow;

function StockPage() {
  const { q } = Route.useSearch();
  const { warehouse, setWarehouse } = useWorkspace();
  const f = useAppliedFilters(
    { q: q ?? "", warehouse, cat: "all", status: "all" },
    { neutral: { q: "", warehouse: "all" }, onApply: (a) => setWarehouse(a.warehouse) },
  );
  const [selected, setSelected] = useState<T | null>(null);
  const [dialog, setDialog] = useState<VoucherKind | null>(null);

  const rows = useMemo(
    () =>
      stock.filter(
        (r) =>
          (f.applied.warehouse === "all" || r.warehouse === f.applied.warehouse) &&
          (f.applied.cat === "all" || r.category === f.applied.cat) &&
          (f.applied.status === "all" || r.status === f.applied.status),
      ),
    [f.applied],
  );
  const t = useTable(rows, {
    search: (r) => `${r.sku} ${r.name}`,
    initialSort: { key: "sku", dir: "asc" },
    query: f.applied.q,
  });
  const reset = f.reset;
  const totalValue = t.filtered.reduce((s, r) => s + r.value, 0);

  const exportExcel = () =>
    toast.success("Đã xuất file Excel", {
      description: `TonKho_${new Date().toISOString().slice(0, 10)}.xlsx · ${t.total} dòng`,
    });

  const p = selected ? productBySku(selected.sku) : null;
  const history = selected
    ? [
        ...receipts
          .filter(
            (r) =>
              r.warehouse === selected.warehouse && r.lines.some((l) => l.sku === selected.sku),
          )
          .map((r) => ({
            code: r.code,
            date: r.createdAt,
            qty: r.lines.find((l) => l.sku === selected.sku)!.qty,
            status: r.status,
          })),
        ...issues
          .filter(
            (r) =>
              r.warehouse === selected.warehouse && r.lines.some((l) => l.sku === selected.sku),
          )
          .map((r) => ({
            code: r.code,
            date: r.createdAt,
            qty: -r.lines.find((l) => l.sku === selected.sku)!.qty,
            status: r.status,
          })),
      ]
    : [];

  return (
    <>
      <PageHeader
        title="Tồn kho"
        description="Số liệu tồn theo từng kho, cập nhật sau mỗi phiếu được ghi sổ."
        actions={
          <>
            <Button variant="outline" onClick={exportExcel}>
              <FileSpreadsheet className="size-4" />
              Xuất Excel
            </Button>
            <Button variant="outline" onClick={() => setDialog("dieu-chuyen")}>
              <ArrowLeftRight className="size-4" />
              Điều chuyển
            </Button>
            <Button variant="outline" onClick={() => setDialog("xuat")}>
              <ArrowUpFromLine className="size-4" />
              Xuất kho
            </Button>
            <Button onClick={() => setDialog("nhap")}>
              <ArrowDownToLine className="size-4" />
              Nhập kho
            </Button>
          </>
        }
      />
      <KpiRow>
        <KpiCard
          icon={Boxes}
          label="Dòng tồn kho"
          value={fmtNum(rows.length)}
          hint="theo bộ lọc hiện tại"
        />
        <KpiCard
          icon={Wallet}
          label="Giá trị tồn"
          value={fmtVndShort(rows.reduce((s, r) => s + r.value, 0))}
          tone="success"
        />
        <KpiCard
          icon={AlertTriangle}
          label="Sắp hết"
          value={fmtNum(rows.filter((r) => r.status === "Sắp hết").length)}
          hint="dưới tồn tối thiểu"
          tone="warning"
        />
        <KpiCard
          icon={PackageX}
          label="Hết hàng"
          value={fmtNum(rows.filter((r) => r.status === "Hết hàng").length)}
          hint="cần bổ sung ngay"
          tone="danger"
        />
      </KpiRow>
      <Panel>
        <Toolbar>
          <SearchInput
            value={f.draft.q}
            onChange={(v) => f.set("q", v)}
            placeholder="Tìm theo mã hoặc tên hàng"
            onEnter={f.apply}
          />
          <FilterSelect
            value={f.draft.warehouse}
            onChange={(v) => f.set("warehouse", v)}
            options={warehouses.map((w) => ({ value: w.code, label: w.name }))}
            allLabel="Tất cả kho"
            className="w-56"
          />
          <FilterSelect
            value={f.draft.cat}
            onChange={(v) => f.set("cat", v)}
            options={toOptions(categories)}
            allLabel="Tất cả nhóm hàng"
          />
          <FilterSelect
            value={f.draft.status}
            onChange={(v) => f.set("status", v)}
            options={toOptions(["Đủ hàng", "Sắp hết", "Hết hàng"])}
            allLabel="Tất cả trạng thái"
            className="w-40"
          />
          <SearchButton onClick={f.apply} dirty={f.dirty} />
          <ResetFilters onClick={f.reset} disabled={!f.hasApplied} />
          <p className="num ml-auto text-sm text-muted-foreground">
            Giá trị tồn: <span className="font-semibold text-foreground">{fmtVnd(totalValue)}</span>
          </p>
        </Toolbar>
        <DataTable minWidth={1120}>
          <thead>
            <tr>
              <SortableHead<T> label="Mã hàng" k="sku" sort={t.sort} onSort={t.toggleSort} />
              <SortableHead<T> label="Tên hàng" k="name" sort={t.sort} onSort={t.toggleSort} />
              <SortableHead<T> label="Nhóm hàng" k="category" sort={t.sort} onSort={t.toggleSort} />
              <SortableHead<T> label="Kho" k="warehouse" sort={t.sort} onSort={t.toggleSort} />
              <Th>ĐVT</Th>
              <SortableHead<T>
                label="Tồn hiện tại"
                k="qty"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <SortableHead<T>
                label="Tồn tối thiểu"
                k="minStock"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <SortableHead<T>
                label="Giá trị tồn"
                k="value"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <SortableHead<T> label="Trạng thái" k="status" sort={t.sort} onSort={t.toggleSort} />
            </tr>
          </thead>
          <tbody>
            {t.pageRows.length === 0 ? (
              <EmptyRow colSpan={9} onReset={reset} />
            ) : (
              t.pageRows.map((r) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onClick={() => setSelected(r)}
                  onKeyDown={(e) => e.key === "Enter" && setSelected(r)}
                  className={cn(
                    "cursor-pointer hover:bg-muted/50 focus-visible:bg-primary-soft focus-visible:outline-none",
                    selected?.id === r.id && "bg-primary-soft",
                  )}
                >
                  <td className="num font-medium text-primary">{r.sku}</td>
                  <td>
                    <ProductCell name={r.name} sku={r.sku} />
                  </td>
                  <td className="text-muted-foreground">{r.category}</td>
                  <td>{whName(r.warehouse)}</td>
                  <td className="text-muted-foreground">{r.unit}</td>
                  <td
                    className={cn(
                      "num text-right font-semibold",
                      r.status === "Hết hàng" && "text-destructive",
                      r.status === "Sắp hết" && "text-warning",
                    )}
                  >
                    {fmtNum(r.qty)}
                  </td>
                  <td className="num text-right text-muted-foreground">{fmtNum(r.minStock)}</td>
                  <td className="num text-right">{fmtVnd(r.value)}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
        <TablePagination {...t} />
      </Panel>

      <DetailSheet
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
        title={selected?.name ?? ""}
        subtitle={
          selected
            ? `${selected.sku} · ${warehouses.find((w) => w.code === selected.warehouse)?.name}`
            : ""
        }
        fields={
          selected && p
            ? [
                [
                  "Tồn hiện tại",
                  <span className="num">
                    {fmtNum(selected.qty)} {selected.unit}
                  </span>,
                ],
                [
                  "Tồn tối thiểu",
                  <span className="num">
                    {fmtNum(selected.minStock)} {selected.unit}
                  </span>,
                ],
                ["Trạng thái", <StatusBadge status={selected.status} />],
                ["Giá trị tồn", <span className="num">{fmtVnd(selected.value)}</span>],
                ["Đơn giá vốn", <span className="num">{fmtVnd(p.price)}</span>],
                ["Vị trí kệ", selected.location],
                ["Nhóm hàng", selected.category],
                ["Barcode", <span className="num">{p.barcode}</span>],
                ["Nhà cung cấp", p.supplier],
                ["Phát sinh gần nhất", <span className="num">{selected.lastMovement}</span>],
              ]
            : []
        }
      >
        {selected && (
          <>
            {selected.status !== "Đủ hàng" && (
              <div className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm">
                <p className="font-medium text-warning">
                  Cần bổ sung {fmtNum(Math.max(selected.minStock * 2 - selected.qty, 0))}{" "}
                  {selected.unit}
                </p>
                <p className="mt-0.5 text-muted-foreground">Gợi ý theo mức tồn tối thiểu × 2.</p>
              </div>
            )}
            <div>
              <p className="mb-2 text-sm font-semibold">Phát sinh gần đây</p>
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Chưa có phiếu nào trong 30 ngày gần nhất.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                  {history.map((h) => (
                    <li key={h.code} className="flex items-center gap-3 px-3 py-2">
                      <span className="num font-medium">{h.code}</span>
                      <span className="num text-muted-foreground">{h.date}</span>
                      <span
                        className={cn(
                          "num ml-auto font-semibold",
                          h.qty > 0 ? "text-success" : "text-foreground",
                        )}
                      >
                        {h.qty > 0 ? "+" : ""}
                        {fmtNum(h.qty)}
                      </span>
                      <StatusBadge status={h.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => setDialog("nhap")}>
                <ArrowDownToLine className="size-4" />
                Nhập thêm
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => setDialog("dieu-chuyen")}>
                <ArrowLeftRight className="size-4" />
                Điều chuyển
              </Button>
            </div>
          </>
        )}
      </DetailSheet>

      {dialog && (
        <VoucherDialog
          kind={dialog}
          open
          onOpenChange={(o) => !o && setDialog(null)}
          presetSku={selected?.sku}
        />
      )}
    </>
  );
}
