import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { countBy, nextCode } from "@/components/app/StatusTabs";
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
  useAppliedFilters,
  useTable,
} from "@/components/app/table-kit";
import { RowActions } from "@/components/app/RowActions";
import { DetailSheet } from "@/components/app/DetailSheet";
import { VoucherDialog } from "@/components/app/VoucherDialog";
import { useWorkspace } from "@/components/app/workspace";
import { transfers as seed, warehouses, whName, type Transfer } from "@/data/mock";
import { fmtNum } from "@/lib/format";

export const Route = createFileRoute("/dieu-chuyen")({
  head: () => ({
    meta: [
      { title: "Điều chuyển kho · SASCO Quản lý kho" },
      { name: "description", content: "Theo dõi phiếu điều chuyển hàng giữa các kho SASCO." },
      { property: "og:title", content: "Điều chuyển kho · SASCO Quản lý kho" },
      {
        property: "og:description",
        content: "Theo dõi phiếu điều chuyển hàng giữa các kho SASCO.",
      },
    ],
  }),
  component: TransfersPage,
});

const statuses = ["Nháp", "Chờ duyệt", "Đã duyệt", "Đang vận chuyển", "Hoàn tất"];
const whOpts = warehouses.map((w) => ({ value: w.code, label: w.name }));

function TransfersPage() {
  const { warehouse, setWarehouse } = useWorkspace();
  const [data, setData] = useState<Transfer[]>(seed);
  const f = useAppliedFilters(
    { q: "", warehouse, to: "all", status: "all" },
    { neutral: { warehouse: "all" }, onApply: (a) => setWarehouse(a.warehouse) },
  );
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);

  const base = data.filter(
    (r) =>
      (f.applied.warehouse === "all" || r.from === f.applied.warehouse) &&
      (f.applied.to === "all" || r.to === f.applied.to),
  );
  const rows = useMemo(
    () => base.filter((r) => f.applied.status === "all" || r.status === f.applied.status),
    [data, f.applied],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const t = useTable(rows, { search: (r) => `${r.code} ${r.owner}`, query: f.applied.q });
  const selected = data.find((r) => r.code === sel);

  return (
    <>
      <PageHeader
        title="Điều chuyển kho"
        description="Chuyển hàng giữa kho tổng và các kho nhà ga, sân bay."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Điều chuyển
          </Button>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[260px_minmax(0,1fr)] grid-cols-[240px_minmax(0,1fr)]">
        <Panel
          title="Bộ lọc"
          action={<ResetFilters onClick={f.reset} disabled={!f.hasApplied} className="size-8" />}
        >
          <div className="space-y-4 px-5 pb-5">
            <label className="block space-y-1.5">
              <span className="text-xs text-muted-foreground">Tìm kiếm</span>
              <SearchInput
                value={f.draft.q}
                onChange={(v) => f.set("q", v)}
                placeholder="Số phiếu, người phụ trách"
                className="w-full"
                onEnter={f.apply}
              />
            </label>
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Kho đi</span>
              <FilterSelect
                value={f.draft.warehouse}
                onChange={(v) => f.set("warehouse", v)}
                options={whOpts}
                allLabel="Tất cả kho"
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Kho đến</span>
              <FilterSelect
                value={f.draft.to}
                onChange={(v) => f.set("to", v)}
                options={whOpts}
                allLabel="Tất cả kho"
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Trạng thái</span>
              <FilterSelect
                value={f.draft.status}
                onChange={(v) => f.set("status", v)}
                options={statuses.map((o) => ({
                  value: o,
                  label: `${o} (${countBy(base, (r) => r.status)[o] ?? 0})`,
                }))}
                allLabel={`Tất cả trạng thái (${base.length})`}
                className="w-full"
              />
            </div>
            <SearchButton onClick={f.apply} dirty={f.dirty} className="w-full" />
          </div>
        </Panel>
        <Panel>
          <DataTable minWidth={900}>
            <thead>
              <tr>
                <SortableHead<Transfer>
                  label="Số phiếu"
                  k="code"
                  sort={t.sort}
                  onSort={t.toggleSort}
                />
                <Th>Kho đi</Th>
                <Th />
                <Th>Kho đến</Th>
                <SortableHead<Transfer>
                  label="Ngày điều chuyển"
                  k="date"
                  sort={t.sort}
                  onSort={t.toggleSort}
                />
                <SortableHead<Transfer>
                  label="Người phụ trách"
                  k="owner"
                  sort={t.sort}
                  onSort={t.toggleSort}
                />
                <SortableHead<Transfer>
                  label="Số lượng"
                  k="totalQty"
                  sort={t.sort}
                  onSort={t.toggleSort}
                  align="right"
                />
                <Th>Trạng thái</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {t.pageRows.length === 0 ? (
                <EmptyRow colSpan={9} onReset={f.reset} />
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
                    <td className="font-medium">{whName(r.from)}</td>
                    <td className="w-6 !px-0 text-muted-foreground">
                      <ArrowRight className="size-4" />
                    </td>
                    <td className="font-medium">{whName(r.to)}</td>
                    <td className="num text-muted-foreground">{r.date}</td>
                    <td>{r.owner}</td>
                    <td className="num text-right">{fmtNum(r.totalQty)}</td>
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
      </div>

      <DetailSheet
        open={!!selected}
        onOpenChange={(o) => !o && setSel(null)}
        title={selected?.code ?? ""}
        subtitle="Phiếu điều chuyển kho"
        status={selected?.status}
        fields={
          selected
            ? [
                ["Kho đi", warehouses.find((w) => w.code === selected.from)?.name],
                ["Kho đến", warehouses.find((w) => w.code === selected.to)?.name],
                ["Ngày điều chuyển", selected.date],
                ["Người phụ trách", selected.owner],
                ["Tổng số lượng", fmtNum(selected.totalQty)],
              ]
            : []
        }
        lines={selected?.lines}
        onStatusChange={(s) =>
          setData((d) =>
            d.map((r) =>
              r.code === sel
                ? {
                    ...r,
                    status: s === "Hoàn tất" && r.status === "Đã duyệt" ? "Đang vận chuyển" : s,
                  }
                : r,
            ),
          )
        }
      />

      <VoucherDialog
        kind="dieu-chuyen"
        open={open}
        onOpenChange={setOpen}
        onSaved={(v) =>
          setData((d) => [
            {
              code: nextCode(
                "DC-2611-",
                d.map((x) => x.code),
              ),
              from: v.warehouse,
              to: v.to!,
              date: v.date,
              owner: v.owner!,
              totalQty: v.lines.reduce((s, l) => s + l.qty, 0),
              status: v.status,
              lines: v.lines,
            },
            ...d,
          ])
        }
      />
    </>
  );
}
