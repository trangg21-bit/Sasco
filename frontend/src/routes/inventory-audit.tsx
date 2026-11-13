import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Toolbar } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { StatusTabs, countBy } from "@/components/app/StatusTabs";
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
import { RowActions } from "@/components/app/RowActions";
import { DetailSheet } from "@/components/app/DetailSheet";
import { VoucherDialog } from "@/components/app/VoucherDialog";
import { useWorkspace } from "@/components/app/workspace";
import { stock, stockCounts as seed, warehouses, whName, type StockCount } from "@/data/mock";
import { fmtNum, fmtVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/inventory-audit")({
  head: () => ({
    meta: [
      { title: "Kiểm kê · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Lập và theo dõi các kỳ kiểm kê tồn kho thực tế tại kho SASCO.",
      },
      { property: "og:title", content: "Kiểm kê · SASCO Quản lý kho" },
      {
        property: "og:description",
        content: "Lập và theo dõi các kỳ kiểm kê tồn kho thực tế tại kho SASCO.",
      },
    ],
  }),
  component: CountsPage,
});

const statuses = ["Nháp", "Đang kiểm", "Chờ duyệt", "Hoàn tất"];

function CountsPage() {
  const { warehouse, setWarehouse } = useWorkspace();
  const [data, setData] = useState<StockCount[]>(seed);
  const f = useAppliedFilters(
    { q: "", warehouse, status: "all", period: "all" },
    { neutral: { warehouse: "all" }, onApply: (a) => setWarehouse(a.warehouse) },
  );
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);

  const base = data.filter(
    (r) =>
      (f.applied.warehouse === "all" || r.warehouse === f.applied.warehouse) &&
      (f.applied.period === "all" || r.period === f.applied.period),
  );
  const rows = useMemo(
    () => base.filter((r) => f.applied.status === "all" || r.status === f.applied.status),
    [data, f.applied],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const t = useTable(rows, { search: (r) => `${r.code} ${r.owner}`, query: f.applied.q });
  const selected = data.find((r) => r.code === sel);
  const diffCls = (n: number) =>
    cn(
      "num text-right",
      n < 0 && "font-semibold text-destructive",
      n > 0 && "font-semibold text-warning",
    );

  return (
    <>
      <PageHeader
        title="Kiểm kê"
        description="Đối chiếu tồn sổ sách với số đếm thực tế theo từng kỳ."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Kiểm kê
          </Button>
        }
      />
      <Panel>
        <StatusTabs
          value={f.draft.status}
          onChange={(v) => f.setLive("status", v)}
          options={statuses}
          counts={countBy(base, (r) => r.status)}
        />
        <Toolbar>
          <SearchInput
            value={f.draft.q}
            onChange={(v) => f.set("q", v)}
            placeholder="Tìm mã kỳ, người phụ trách"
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
            value={f.draft.period}
            onChange={(v) => f.set("period", v)}
            options={toOptions([...new Set(data.map((d) => d.period))])}
            allLabel="Tất cả kỳ"
            className="w-44"
          />
          <SearchButton onClick={f.apply} dirty={f.dirty} />
          <ResetFilters onClick={f.reset} disabled={!f.hasApplied} />
        </Toolbar>
        <DataTable minWidth={1040}>
          <thead>
            <tr>
              <SortableHead<StockCount>
                label="Mã kỳ"
                k="code"
                sort={t.sort}
                onSort={t.toggleSort}
              />
              <Th>Kỳ kiểm kê</Th>
              <Th>Kho</Th>
              <SortableHead<StockCount>
                label="Mã hàng cần kiểm"
                k="itemCount"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <Th align="right">Đã kiểm</Th>
              <SortableHead<StockCount>
                label="Chênh lệch SL"
                k="diffQty"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <SortableHead<StockCount>
                label="Chênh lệch giá trị"
                k="diffValue"
                sort={t.sort}
                onSort={t.toggleSort}
                align="right"
              />
              <Th>Hạn hoàn thành</Th>
              <Th>Trạng thái</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {t.pageRows.length === 0 ? (
              <EmptyRow colSpan={10} onReset={f.reset} />
            ) : (
              t.pageRows.map((r) => (
                <tr
                  key={r.code}
                  tabIndex={0}
                  onClick={() => setSel(r.code)}
                  onKeyDown={(e) => e.key === "Enter" && setSel(r.code)}
                  className="cursor-pointer hover:bg-muted/50 focus-visible:bg-primary-soft focus-visible:outline-none"
                >
                  <td className="num font-medium text-primary">{r.code}</td>
                  <td>{r.period}</td>
                  <td className="font-medium">{whName(r.warehouse)}</td>
                  <td className="num text-right">{fmtNum(r.itemCount)}</td>
                  <td className="num text-right text-muted-foreground">
                    {r.counted}/{r.itemCount}
                  </td>
                  <td className={diffCls(r.diffQty)}>
                    {r.diffQty > 0 ? "+" : ""}
                    {fmtNum(r.diffQty)}
                  </td>
                  <td className={diffCls(r.diffValue)}>
                    {r.diffValue > 0 ? "+" : ""}
                    {fmtVnd(r.diffValue)}
                  </td>
                  <td className="num text-muted-foreground">{r.dueDate}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <RowActions
                    code={r.code}
                    onEdit={() => setSel(r.code)}
                    onDelete={() => setData((d) => d.filter((x) => x.code !== r.code))}
                  />
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
        <TablePagination {...t} />
      </Panel>

      <DetailSheet
        open={!!selected}
        onOpenChange={(o) => !o && setSel(null)}
        title={selected?.code ?? ""}
        subtitle={
          selected
            ? `${selected.period} · ${warehouses.find((w) => w.code === selected.warehouse)?.name}`
            : ""
        }
        status={selected?.status}
        fields={
          selected
            ? [
                ["Người phụ trách", selected.owner],
                ["Hạn hoàn thành", selected.dueDate],
                ["Tiến độ", `${selected.counted}/${selected.itemCount} mã hàng`],
                [
                  "Chênh lệch",
                  <span className={diffCls(selected.diffQty)}>
                    {fmtNum(selected.diffQty)} · {fmtVnd(selected.diffValue)}
                  </span>,
                ],
              ]
            : []
        }
        onStatusChange={(s) =>
          setData((d) => d.map((r) => (r.code === sel ? { ...r, status: s } : r)))
        }
      >
        {selected && (
          <div>
            <p className="mb-2 text-sm font-semibold">Danh sách mã hàng cần kiểm</p>
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {stock
                .filter((s) => s.warehouse === selected.warehouse)
                .map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="num w-28 text-muted-foreground">{s.sku}</span>
                    <span className="flex-1">{s.name}</span>
                    <span className="num">
                      {fmtNum(s.qty)} {s.unit}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </DetailSheet>

      <VoucherDialog
        kind="kiem-ke"
        open={open}
        onOpenChange={setOpen}
        onSaved={(v) =>
          setData((d) => [
            {
              code: `KK-${String(Date.now()).slice(-4)}-${warehouses.find((w) => w.code === v.warehouse)!.code}`,
              period: v.period!,
              warehouse: v.warehouse,
              itemCount: stock.filter((s) => s.warehouse === v.warehouse).length,
              counted: 0,
              diffQty: 0,
              diffValue: 0,
              owner: v.owner!,
              status: v.status,
              dueDate: v.date,
            },
            ...d,
          ])
        }
      />
    </>
  );
}
