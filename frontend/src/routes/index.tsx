import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ClipboardCheck,
  ChevronRight,
  Boxes,
  Wallet,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { DataTable, FilterSelect, Th, useAppliedFilters } from "@/components/app/table-kit";
import { useWorkspace } from "@/components/app/workspace";
import {
  categories,
  dataUpdatedAt,
  issues,
  movement,
  products,
  receipts,
  stock,
  transfers,
  warehouses,
  whName,
} from "@/data/mock";
import { fmtNum, fmtVndShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AppRoute } from "@/lib/admin-api";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tổng quan kho · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Tổng quan tồn kho, biến động nhập xuất và phiếu chờ xử lý tại các kho SASCO.",
      },
      { property: "og:title", content: "Tổng quan kho · SASCO Quản lý kho" },
      { property: "og:description", content: "Tổng quan tồn kho và nghiệp vụ kho SASCO." },
    ],
  }),
  component: Dashboard,
});

const ranges = [
  { value: "14", label: "14 ngày gần nhất" },
  { value: "7", label: "7 ngày gần nhất" },
];
const kindIcon = {
  nhap: ArrowDownToLine,
  xuat: ArrowUpFromLine,
  "dieu-chuyen": ArrowLeftRight,
  "kiem-ke": ClipboardCheck,
};

function Dashboard() {
  const { warehouse, setWarehouse } = useWorkspace();
  const f = useAppliedFilters(
    { range: "14", warehouse },
    { neutral: { warehouse: "all" }, onApply: (a) => setWarehouse(a.warehouse) },
  );
  const inWh = <T extends { warehouse: string }>(r: T) =>
    f.applied.warehouse === "all" || r.warehouse === f.applied.warehouse;

  const rows = stock.filter(inWh);
  const kpis = useMemo(() => {
    const pending =
      [...receipts, ...issues].filter(inWh).filter((r) => r.status === "Chờ duyệt").length +
      transfers.filter(
        (t) =>
          (f.applied.warehouse === "all" ||
            t.from === f.applied.warehouse ||
            t.to === f.applied.warehouse) &&
          t.status === "Chờ duyệt",
      ).length;
    return {
      skus: new Set(rows.map((r) => r.sku)).size,
      value: rows.reduce((s, r) => s + r.value, 0),
      low: rows.filter((r) => r.status === "Sắp hết").length,
      out: rows.filter((r) => r.status === "Hết hàng").length,
      pending,
    };
  }, [f.applied.warehouse]); // eslint-disable-line react-hooks/exhaustive-deps
  const attention = rows
    .filter((r) => r.status !== "Đủ hàng")
    .sort((a, b) => a.qty / a.minStock - b.qty / b.minStock);
  const pendingList = [
    ...receipts
      .filter(inWh)
      .filter((r) => r.status === "Chờ duyệt")
      .map((r) => ({
        kind: "nhap" as const,
        code: r.code,
        party: r.supplier,
        date: r.createdAt,
        qty: r.totalQty,
      })),
    ...issues
      .filter(inWh)
      .filter((r) => r.status === "Chờ duyệt")
      .map((r) => ({
        kind: "xuat" as const,
        code: r.code,
        party: whName(r.warehouse),
        date: r.createdAt,
        qty: r.totalQty,
      })),
  ];
  const chart = movement.slice(-Number(f.applied.range));
  const sumIn = chart.reduce((s, d) => s + d.nhap, 0),
    sumOut = chart.reduce((s, d) => s + d.xuat, 0);
  const pie = categories
    .map((c) => ({
      name: c,
      value: rows.filter((r) => r.category === c).reduce((s, r) => s + r.value, 0),
    }))
    .filter((d) => d.value > 0);
  const pieTotal = pie.reduce((s, d) => s + d.value, 0);
  const pieColors = [
    "var(--chart-1)",
    "var(--chart-3)",
    "var(--chart-2)",
    "var(--chart-4)",
    "var(--chart-5)",
  ];

  return (
    <>
      <PageHeader
        title="Tổng quan kho"
        description={
          <>
            Dữ liệu cập nhật lúc{" "}
            <span className="num font-medium text-foreground">{dataUpdatedAt}</span>
          </>
        }
        actions={
          <>
            <FilterSelect
              value={f.applied.range === "14" ? "all" : f.applied.range}
              onChange={(v) => f.setLive("range", v === "all" ? "14" : v)}
              options={ranges.slice(1)}
              allLabel="14 ngày gần nhất"
              className="w-44"
            />
            <FilterSelect
              value={f.applied.warehouse}
              onChange={(v) => {
                f.setLive("warehouse", v);
                setWarehouse(v);
              }}
              options={warehouses.map((w) => ({ value: w.code, label: w.name }))}
              allLabel="Tất cả kho"
              className="w-60"
            />
          </>
        }
      />

      <KpiRow>
        <KpiCard
          icon={Boxes}
          label="Tổng mã hàng"
          value={fmtNum(kpis.skus)}
          hint={`trên ${fmtNum(products.length)} mã trong danh mục`}
          to={AppRoute.Products}
        />
        <KpiCard
          icon={Wallet}
          label="Tổng giá trị tồn"
          value={fmtVndShort(kpis.value)}
          hint="Theo giá vốn bình quân"
          to={AppRoute.Reports}
          tone="success"
        />
        <KpiCard
          icon={AlertTriangle}
          label="Sắp hết / hết hàng"
          value={`${kpis.low} / ${kpis.out}`}
          hint="Dưới mức tồn tối thiểu"
          to={AppRoute.Inventory}
          tone={kpis.low + kpis.out > 0 ? "warning" : "success"}
        />
        <KpiCard
          icon={Clock}
          label="Phiếu chờ xử lý"
          value={fmtNum(kpis.pending)}
          hint="Nhập, xuất, điều chuyển chờ duyệt"
          to={AppRoute.Receipts}
          tone={kpis.pending > 0 ? "warning" : "success"}
        />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Biến động nhập / xuất (số lượng đơn vị)"
          action={
            <p className="num text-xs text-muted-foreground">
              Nhập <b className="text-foreground">{fmtNum(sumIn)}</b> · Xuất{" "}
              <b className="text-foreground">{fmtNum(sumOut)}</b>
            </p>
          }
        >
          <div className="h-[17rem] px-2 py-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} barGap={2} margin={{ left: 0, right: 12 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={{
                    borderRadius: 12,
                    border: "none",
                    boxShadow: "var(--shadow-pop)",
                    fontSize: 13,
                  }}
                  formatter={(v: number, n) => [fmtNum(v), n]}
                  labelFormatter={(l) => `Ngày ${l}/2026`}
                />
                <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="nhap"
                  name="Nhập kho"
                  fill="var(--chart-1)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="xuat"
                  name="Xuất kho"
                  fill="var(--chart-2)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title={
            <>
              Phiếu chờ duyệt{" "}
              <span className="num ml-1 font-normal text-muted-foreground">
                ({pendingList.length})
              </span>
            </>
          }
          action={
            <Link to={AppRoute.Receipts} className="text-xs font-medium text-primary hover:underline">
              Xem tất cả
            </Link>
          }
        >
          {pendingList.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-success-soft">
                <ClipboardCheck className="size-6 text-success" />
              </div>
              <p className="mt-3 text-sm font-medium">Không có phiếu chờ duyệt</p>
              <p className="text-xs text-muted-foreground">Mọi phiếu tại kho này đã được xử lý.</p>
            </div>
          ) : (
            <ul className="px-1.5 py-1.5 space-y-1">
              {pendingList.slice(0, 5).map((a) => {
                const Icon = kindIcon[a.kind];
                return (
                  <li key={a.code}>
                    <Link
                      to={a.kind === "nhap" ? AppRoute.Receipts : AppRoute.Issues}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted"
                    >
                      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning">
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="num truncate text-xs font-semibold">{a.code}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {a.party} · {a.date}
                        </p>
                      </div>
                      <span className="num text-xs font-bold">{fmtNum(a.qty)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel
          title="Cơ cấu giá trị tồn theo nhóm hàng"
          action={
            <p className="num text-xs text-muted-foreground">
              Tổng <b className="text-foreground">{fmtVndShort(pieTotal)}</b>
            </p>
          }
        >
          {pie.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-muted-foreground">
              Không có dữ liệu tồn kho tại kho này.
            </div>
          ) : (
            <div className="h-[17rem] px-2 py-3">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "none",
                      boxShadow: "var(--shadow-pop)",
                      fontSize: 13,
                    }}
                    formatter={(v: number, n) => [fmtVndShort(v), n]}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={10}
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(v: string) => <span className="text-muted-foreground">{v}</span>}
                  />
                  <Pie
                    data={pie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="55%"
                    outerRadius="80%"
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {pie.map((d, i) => (
                      <Cell key={d.name} fill={pieColors[i % pieColors.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          className="xl:col-span-2"
          title={
            <>
              Hàng hóa cần chú ý{" "}
              <span className="num ml-1 font-normal text-muted-foreground">
                ({attention.length})
              </span>
            </>
          }
          action={
            <Link
              to={AppRoute.Inventory}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Xem tồn kho <ChevronRight className="size-3.5" />
            </Link>
          }
        >
          <DataTable minWidth={700}>
            <thead>
              <tr>
                <Th>Mã hàng</Th>
                <Th>Tên hàng</Th>
                <Th>Kho</Th>
                <Th align="right">Tồn hiện tại</Th>
                <Th align="right">Tồn tối thiểu</Th>
                <Th>Trạng thái</Th>
              </tr>
            </thead>
            <tbody>
              {attention.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                    Không có mã hàng nào dưới mức tồn tối thiểu tại kho này.
                  </td>
                </tr>
              ) : (
                attention.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/40">
                    <td className="num font-medium text-primary">{r.sku}</td>
                    <td>{r.name}</td>
                    <td className="text-muted-foreground">{whName(r.warehouse)}</td>
                    <td
                      className={cn(
                        "num text-right font-semibold",
                        r.qty === 0 ? "text-destructive" : "text-warning",
                      )}
                    >
                      {fmtNum(r.qty)}{" "}
                      <span className="font-normal text-muted-foreground">{r.unit}</span>
                    </td>
                    <td className="num text-right text-muted-foreground">{fmtNum(r.minStock)}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </DataTable>
        </Panel>
      </div>
    </>
  );
}
