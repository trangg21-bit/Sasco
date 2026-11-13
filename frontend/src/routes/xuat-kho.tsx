import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, FileSpreadsheet, FileText, Clock, CheckCircle2, Package } from "lucide-react";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Toolbar } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { StatusTabs, countBy, nextCode } from "@/components/app/StatusTabs";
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
import {
  currentUser,
  issueReasons,
  issues as seed,
  warehouses,
  whName,
  type Issue,
} from "@/data/mock";
import { fmtNum } from "@/lib/format";

export const Route = createFileRoute("/xuat-kho")({
  head: () => ({
    meta: [
      { title: "Xuất kho · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Danh sách phiếu xuất kho cho quầy bán, phòng chờ và suất ăn hàng không SASCO.",
      },
      { property: "og:title", content: "Xuất kho · SASCO Quản lý kho" },
      {
        property: "og:description",
        content: "Danh sách phiếu xuất kho cho quầy bán, phòng chờ và suất ăn hàng không SASCO.",
      },
    ],
  }),
  component: IssuesPage,
});

const statuses = ["Nháp", "Chờ duyệt", "Đã duyệt", "Hoàn tất", "Đã hủy"];

function IssuesPage() {
  const { warehouse, setWarehouse } = useWorkspace();
  const [data, setData] = useState<Issue[]>(seed);
  const f = useAppliedFilters(
    { q: "", warehouse, status: "all", reason: "all" },
    { neutral: { warehouse: "all" }, onApply: (a) => setWarehouse(a.warehouse) },
  );
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);

  const base = data.filter(
    (r) =>
      (f.applied.warehouse === "all" || r.warehouse === f.applied.warehouse) &&
      (f.applied.reason === "all" || r.reason === f.applied.reason),
  );
  const rows = useMemo(
    () => base.filter((r) => f.applied.status === "all" || r.status === f.applied.status),
    [data, f.applied],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const t = useTable(rows, {
    search: (r) => `${r.code} ${r.receiver} ${r.createdBy} ${r.reason}`,
    query: f.applied.q,
  });
  const selected = data.find((r) => r.code === sel);

  return (
    <>
      <PageHeader
        title="Xuất kho"
        description="Quản lý phiếu xuất hàng khỏi kho theo lý do và đơn vị nhận."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                toast.success("Đã xuất file Excel", { description: `${t.total} phiếu xuất` })
              }
            >
              <FileSpreadsheet className="size-4" />
              Xuất Excel
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-4" />
              Tạo phiếu xuất
            </Button>
          </>
        }
      />
      <KpiRow>
        <KpiCard icon={FileText} label="Tổng phiếu xuất" value={fmtNum(base.length)} />
        <KpiCard
          icon={Clock}
          label="Chờ duyệt"
          value={fmtNum(base.filter((r) => r.status === "Chờ duyệt").length)}
          hint="cần xử lý"
          tone="warning"
        />
        <KpiCard
          icon={CheckCircle2}
          label="Hoàn tất"
          value={fmtNum(base.filter((r) => r.status === "Hoàn tất").length)}
          tone="success"
        />
        <KpiCard
          icon={Package}
          label="Tổng số lượng xuất"
          value={fmtNum(base.reduce((s, r) => s + r.totalQty, 0))}
        />
      </KpiRow>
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
            placeholder="Tìm số phiếu, đơn vị nhận, người tạo"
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
            value={f.draft.reason}
            onChange={(v) => f.set("reason", v)}
            options={toOptions(issueReasons)}
            allLabel="Tất cả lý do xuất"
            className="w-60"
          />
          <SearchButton onClick={f.apply} dirty={f.dirty} />
          <ResetFilters onClick={f.reset} disabled={!f.hasApplied} />
        </Toolbar>
        <DataTable minWidth={1040}>
          <thead>
            <tr>
              <SortableHead<Issue> label="Số phiếu" k="code" sort={t.sort} onSort={t.toggleSort} />
              <SortableHead<Issue>
                label="Lý do xuất"
                k="reason"
                sort={t.sort}
                onSort={t.toggleSort}
              />
              <SortableHead<Issue>
                label="Bộ phận / đơn vị nhận"
                k="receiver"
                sort={t.sort}
                onSort={t.toggleSort}
              />
              <Th>Kho xuất</Th>
              <SortableHead<Issue>
                label="Ngày tạo"
                k="createdAt"
                sort={t.sort}
                onSort={t.toggleSort}
              />
              <Th>Người tạo</Th>
              <SortableHead<Issue>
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
                  <td>{r.reason}</td>
                  <td className="font-medium">{r.receiver}</td>
                  <td>{whName(r.warehouse)}</td>
                  <td className="num text-muted-foreground">{r.createdAt}</td>
                  <td>{r.createdBy}</td>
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

      <DetailSheet
        open={!!selected}
        onOpenChange={(o) => !o && setSel(null)}
        title={selected?.code ?? ""}
        subtitle="Phiếu xuất kho"
        status={selected?.status}
        fields={
          selected
            ? [
                ["Lý do xuất", selected.reason],
                ["Đơn vị nhận", selected.receiver],
                ["Kho xuất", warehouses.find((w) => w.code === selected.warehouse)?.name],
                ["Ngày tạo", selected.createdAt],
                ["Người tạo", selected.createdBy],
                ["Tổng số lượng", fmtNum(selected.totalQty)],
              ]
            : []
        }
        lines={selected?.lines}
        onStatusChange={(s) =>
          setData((d) => d.map((r) => (r.code === sel ? { ...r, status: s } : r)))
        }
      />

      <VoucherDialog
        kind="xuat"
        open={open}
        onOpenChange={setOpen}
        onSaved={(v) =>
          setData((d) => [
            {
              code: nextCode(
                "PX-2611-",
                d.map((x) => x.code),
              ),
              reason: v.reason!,
              receiver: v.receiver!,
              warehouse: v.warehouse,
              createdAt: v.date,
              createdBy: currentUser.name,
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
