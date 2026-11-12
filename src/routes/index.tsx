import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, ClipboardCheck, ChevronRight } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { DataTable, FilterSelect, Th } from "@/components/app/table-kit";
import { useWorkspace } from "@/components/app/workspace";
import { activities, dataUpdatedAt, issues, movement, products, receipts, stock, transfers, warehouses, whName } from "@/data/mock";
import { fmtNum, fmtVndShort } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tổng quan kho · SASCO Quản lý kho" },
      { name: "description", content: "Tổng quan tồn kho, biến động nhập xuất và phiếu chờ xử lý tại các kho SASCO." },
      { property: "og:title", content: "Tổng quan kho · SASCO Quản lý kho" },
      { property: "og:description", content: "Tổng quan tồn kho và nghiệp vụ kho SASCO." },
    ],
  }),
  component: Dashboard,
});

const ranges = [{ value: "14", label: "14 ngày gần nhất" }, { value: "7", label: "7 ngày gần nhất" }];
const kindIcon = { nhap: ArrowDownToLine, xuat: ArrowUpFromLine, "dieu-chuyen": ArrowLeftRight, "kiem-ke": ClipboardCheck };

function Dashboard() {
  const { warehouse, setWarehouse } = useWorkspace();
  const [range, setRange] = useState("14");
  const inWh = <T extends { warehouse: string }>(r: T) => warehouse === "all" || r.warehouse === warehouse;

  const rows = stock.filter(inWh);
  const kpis = useMemo(() => {
    const pending = [...receipts, ...issues].filter(inWh).filter((r) => r.status === "Chờ duyệt").length
      + transfers.filter((t) => (warehouse === "all" || t.from === warehouse || t.to === warehouse) && t.status === "Chờ duyệt").length;
    return {
      skus: new Set(rows.map((r) => r.sku)).size,
      value: rows.reduce((s, r) => s + r.value, 0),
      low: rows.filter((r) => r.status === "Sắp hết").length,
      out: rows.filter((r) => r.status === "Hết hàng").length,
      pending,
    };
  }, [warehouse]); // eslint-disable-line react-hooks/exhaustive-deps
  const attention = rows.filter((r) => r.status !== "Đủ hàng").sort((a, b) => a.qty / a.minStock - b.qty / b.minStock);
  const chart = movement.slice(-Number(range));
  const sumIn = chart.reduce((s, d) => s + d.nhap, 0), sumOut = chart.reduce((s, d) => s + d.xuat, 0);

  return (
    <>
      <PageHeader
        title="Tổng quan kho"
        description={<>Dữ liệu cập nhật lúc <span className="num font-medium text-foreground">{dataUpdatedAt}</span></>}
        actions={<>
          <FilterSelect value={range === "14" ? "all" : range} onChange={(v) => setRange(v === "all" ? "14" : v)} options={ranges.slice(1)} allLabel="14 ngày gần nhất" className="w-44" />
          <FilterSelect value={warehouse} onChange={setWarehouse} options={warehouses.map((w) => ({ value: w.code, label: w.name }))} allLabel="Tất cả kho" className="w-60" />
        </>}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Tổng mã hàng" value={fmtNum(kpis.skus)} hint={`trên ${fmtNum(products.length)} mã trong danh mục`} to="/hang-hoa" />
        <Kpi label="Tổng giá trị tồn" value={fmtVndShort(kpis.value)} hint="Theo giá vốn bình quân" to="/bao-cao" />
        <Kpi label="Sắp hết / hết hàng" value={`${kpis.low} / ${kpis.out}`} hint="Dưới mức tồn tối thiểu" to="/ton-kho" alert={kpis.low + kpis.out > 0} />
        <Kpi label="Phiếu chờ xử lý" value={fmtNum(kpis.pending)} hint="Nhập, xuất, điều chuyển chờ duyệt" to="/nhap-kho" alert={kpis.pending > 0} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Biến động nhập / xuất (số lượng đơn vị)" action={<p className="num text-xs text-muted-foreground">Nhập <b className="text-foreground">{fmtNum(sumIn)}</b> · Xuất <b className="text-foreground">{fmtNum(sumOut)}</b></p>}>
          <div className="h-[22rem] px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} barGap={2} margin={{ left: 0, right: 12 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 13 }} formatter={(v: number, n) => [fmtNum(v), n]} labelFormatter={(l) => `Ngày ${l}/2026`} />
                <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="nhap" name="Nhập kho" fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="xuat" name="Xuất kho" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Hoạt động gần đây">
          <ul>
            {activities.slice(0, 5).map((a) => {
              const Icon = kindIcon[a.kind];
              return (
                <li key={a.code} className="flex gap-3 border-b border-border px-4 py-3 last:border-0">
                  <div className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><Icon className="size-4" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">{a.text}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusBadge status={a.status} />
                      <span className="num text-xs text-muted-foreground">{a.code} · {a.who} · {a.time}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel className="mt-4" title={<>Hàng hóa cần chú ý <span className="num ml-1 font-normal text-muted-foreground">({attention.length})</span></>} action={<Link to="/ton-kho" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Xem tồn kho <ChevronRight className="size-4" /></Link>}>
        <DataTable minWidth={820}>
          <thead><tr><Th>Mã hàng</Th><Th>Tên hàng</Th><Th>Kho</Th><Th align="right">Tồn hiện tại</Th><Th align="right">Tồn tối thiểu</Th><Th>Trạng thái</Th></tr></thead>
          <tbody>
            {attention.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">Không có mã hàng nào dưới mức tồn tối thiểu tại kho này.</td></tr>
            ) : attention.map((r) => (
              <tr key={r.id} className="hover:bg-muted/40">
                <td className="num font-medium text-primary">{r.sku}</td>
                <td>{r.name}</td>
                <td className="text-muted-foreground">{whName(r.warehouse)}</td>
                <td className={cn("num text-right font-semibold", r.qty === 0 ? "text-destructive" : "text-warning")}>{fmtNum(r.qty)} <span className="font-normal text-muted-foreground">{r.unit}</span></td>
                <td className="num text-right text-muted-foreground">{fmtNum(r.minStock)}</td>
                <td><StatusBadge status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>
    </>
  );
}

function Kpi({ label, value, hint, to, alert }: { label: string; value: string; hint: string; to: "/hang-hoa" | "/bao-cao" | "/ton-kho" | "/nhap-kho"; alert?: boolean }) {
  return (
    <Link to={to} className="group rounded-lg border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        {alert && <span className="size-2 rounded-full bg-warning" aria-label="Cần xử lý" />}
      </div>
      <p className="num mt-2 font-display text-2xl font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Link>
  );
}
