import { useState } from "react";
import { format } from "date-fns";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Boxes, Wallet, AlertTriangle, ScanBarcode, PackagePlus } from "lucide-react";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/components/app/AuthProvider";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { FilterSelect, useAppliedFilters } from "@/components/app/table-kit";
import { CommonTable, type TableColumn } from "@/components/common";
import { ATTENTION_STATUS_LABEL } from "@/constants/dashboard.constants";
import { PeriodFilter } from "@/features/dashboard/PeriodFilter";
import { defaultPeriod, periodParams } from "@/lib/dashboard-period";
import { WarehouseRoute } from "@/constants/warehouse.constants";
import { useDashboardOverview } from "@/hooks/dashboard.hooks";
import { useAssignedWarehouses } from "@/hooks/warehouse.hooks";
import { fmtNum, fmtVndShort } from "@/lib/format";
import { keyOf } from "@/lib/typed-key";
import { AppRoute, Permission } from "@/lib/admin-api";
import type { DashboardAttentionItem, DashboardOverview } from "@/types/dashboard.types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tổng quan · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Tổng quan tồn kho, biến động nhập xuất và phiếu nhập gần đây tại các kho SASCO.",
      },
      { property: "og:title", content: "Tổng quan kho · SASCO Quản lý kho" },
      { property: "og:description", content: "Tổng quan tồn kho và nghiệp vụ kho SASCO." },
    ],
  }),
  component: Dashboard,
});

const ALL = "all";
const PIE_COLORS = [
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const attentionKey = keyOf<DashboardAttentionItem>();
const ATTENTION_STATUS_MAP = Object.fromEntries(
  Object.entries(ATTENTION_STATUS_LABEL).map(([status, label]) => [status, { label }]),
);
const ATTENTION_COLUMNS: TableColumn<DashboardAttentionItem>[] = [
  { key: attentionKey("skuCode"), title: "Mã hàng", primary: true },
  { key: attentionKey("skuName"), title: "Tên hàng", maxLength: 30 },
  { key: attentionKey("warehouseName"), title: "Kho" },
  {
    key: attentionKey("quantity"),
    title: "Tồn hiện tại",
    type: "number",
    render: (r) => `${fmtNum(r.quantity)} ${r.unit}`,
    cellClassName: (r) =>
      r.quantity === 0 ? "font-semibold text-destructive" : "font-semibold text-warning",
  },
  {
    key: attentionKey("minStock"),
    title: "Tồn tối thiểu",
    type: "number",
    render: (r) => (r.minStock > 0 ? fmtNum(r.minStock) : "Chưa đặt"),
    cellClassName: "text-muted-foreground",
  },
  {
    key: attentionKey("status"),
    title: "Trạng thái",
    type: "status",
    statusMap: ATTENTION_STATUS_MAP,
  },
];

/** Dữ liệu trống khi chưa tải xong hoặc chưa có quyền xem. */
const EMPTY: DashboardOverview = {
  updatedAt: "",
  dateFrom: "",
  dateTo: "",
  granularity: "day",
  kpis: {
    skuInStock: 0,
    skuTotal: 0,
    productTotal: 0,
    stockValue: 0,
    lowCount: 0,
    outCount: 0,
  },
  movements: [],
  inboundTotal: 0,
  outboundTotal: 0,
  recentReceipts: [],
  rfid: { created: 0, inStock: 0, sold: 0, lost: 0, void: 0 },
  valueByGroup: [],
  attention: { total: 0, items: [] },
};

/** yyyy-MM-dd → dd/MM (hoặc dd/MM/yyyy). */
const fmtDay = (iso: string, withYear = false) => {
  const [y, m, d] = iso.split("-");
  return withYear ? `${d}/${m}/${y}` : `${d}/${m}`;
};
/** yyyy-MM-dd (ngày đầu tháng) → MM/yyyy. */
const fmtMonth = (iso: string) => {
  const [y, m] = iso.split("-");
  return `${m}/${y}`;
};
const fmtUpdatedAt = (iso: string) => (iso ? new Date(iso).toLocaleString("vi-VN") : "—");

function Dashboard() {
  const auth = useAuth();
  const canRead = auth.can(Permission.InventoryRead);
  const f = useAppliedFilters({ warehouse: ALL }, { neutral: { warehouse: ALL } });
  const [period, setPeriod] = useState(() => defaultPeriod());
  const warehouses = useAssignedWarehouses(WarehouseRoute.Inventory, canRead);
  // Khoảng tùy chọn chưa chọn đủ ngày thì chưa gọi API, vẫn giữ số liệu đang hiển thị
  const range = periodParams(period);
  const overview = useDashboardOverview(
    { ...range, warehouseId: f.applied.warehouse === ALL ? undefined : f.applied.warehouse },
    canRead && range !== null,
  );
  const data = overview.data ?? EMPTY;
  const { kpis, recentReceipts, attention, rfid } = data;

  const monthly = data.granularity === "month";
  const periodText = data.dateFrom
    ? `${fmtDay(data.dateFrom, true)} – ${fmtDay(data.dateTo, true)}`
    : "";
  const chart = data.movements.map((d) => ({
    day: monthly ? fmtMonth(d.date) : fmtDay(d.date),
    date: d.date,
    nhap: d.inbound,
    xuat: d.outbound,
  }));
  const pie = data.valueByGroup.map((g) => ({ name: g.name, value: g.value }));
  const pieTotal = pie.reduce((s, d) => s + d.value, 0);
  const pct = (v: number) => (pieTotal > 0 ? Math.round((v / pieTotal) * 100) : 0);

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description={
          <>
            Dữ liệu cập nhật lúc{" "}
            <span className="num font-medium text-foreground">{fmtUpdatedAt(data.updatedAt)}</span>
          </>
        }
        actions={
          <>
            <PeriodFilter value={period} onChange={setPeriod} />
            <FilterSelect
              value={f.applied.warehouse}
              onChange={(v) => f.setLive("warehouse", v)}
              options={(warehouses.data ?? []).map((w) => ({ value: w.id, label: w.name }))}
              allLabel="Tất cả kho"
              className="w-60"
            />
          </>
        }
      />

      <KpiRow>
        <KpiCard
          icon={Boxes}
          label="Tổng mã hàng (SKU)"
          value={fmtNum(kpis.skuTotal)}
          hint={`${fmtNum(kpis.productTotal)} sản phẩm · ${fmtNum(kpis.skuInStock)} mã đang có tồn`}
          to={AppRoute.Products}
        />
        <KpiCard
          icon={Wallet}
          label="Tổng giá trị tồn"
          value={fmtVndShort(kpis.stockValue)}
          hint="Theo giá vốn bình quân"
          tone="success"
        />
        <KpiCard
          icon={AlertTriangle}
          label="Sắp hết / hết hàng"
          value={`${kpis.lowCount} / ${kpis.outCount}`}
          hint="Dưới mức tồn tối thiểu"
          to={AppRoute.InventoryMovements}
          tone={kpis.lowCount + kpis.outCount > 0 ? "warning" : "success"}
        />
        <KpiCard
          icon={ScanBarcode}
          label="Tem RFID trong kho"
          value={fmtNum(rfid.inStock)}
          hint={`Mới tạo ${fmtNum(rfid.created)} · Đã bán ${fmtNum(rfid.sold)} · Thất lạc ${fmtNum(rfid.lost)} · Hủy ${fmtNum(rfid.void)}`}
          to={AppRoute.Rfid}
        />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title={`Biến động nhập / xuất kho theo ${monthly ? "tháng" : "ngày"} (số lượng)`}
          action={
            <p className="num text-xs text-muted-foreground">
              {periodText && <>{periodText} · </>}
              Nhập <b className="text-foreground">{fmtNum(data.inboundTotal)}</b> · Xuất{" "}
              <b className="text-foreground">{fmtNum(data.outboundTotal)}</b>
            </p>
          }
        >
          <div className="h-[17rem] px-2 py-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} barGap={2} margin={{ left: 0, right: 12 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="day"
                  minTickGap={8}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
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
                  labelFormatter={(l, items) => {
                    const iso = (items?.[0]?.payload as { date?: string } | undefined)?.date;
                    if (!iso) return l;
                    return monthly ? `Tháng ${fmtMonth(iso)}` : `Ngày ${fmtDay(iso, true)}`;
                  }}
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
          title="Phiếu nhập gần đây"
          action={
            <Link
              to={AppRoute.Receipts}
              className="text-xs font-medium text-primary hover:underline"
            >
              Xem tất cả
            </Link>
          }
        >
          {recentReceipts.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted">
                <PackagePlus className="size-6 text-muted-foreground" />
              </div>
              <p className="mt-3 text-sm font-medium">Chưa có phiếu nhập</p>
            </div>
          ) : (
            <ul>
              {recentReceipts.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-3 border-b border-border/60 px-5 py-3 last:border-0"
                >
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                    <PackagePlus className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="num truncate text-sm font-semibold">{r.code}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {r.party} · {r.warehouseName}
                    </p>
                    <p className="num text-[11px] text-muted-foreground">
                      {format(new Date(r.createdAt), "HH:mm dd/MM/yyyy")}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="num text-lg font-bold leading-none text-success">
                      +{fmtNum(r.quantity)}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">đơn vị</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel title="Cơ cấu giá trị tồn theo nhóm hàng">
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
                    formatter={(v: number, n) => [`${fmtVndShort(v)} (${pct(v)}%)`, n]}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={10}
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(v: string, entry) => {
                      const value = (entry.payload as { value?: number } | undefined)?.value ?? 0;
                      return (
                        <span className="text-muted-foreground">
                          {v} · {fmtVndShort(value)} ({pct(value)}%)
                        </span>
                      );
                    }}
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
                      <Cell key={d.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                    <Label
                      position="center"
                      content={({ viewBox }) => {
                        const { cx, cy } = viewBox as { cx: number; cy: number };
                        return (
                          <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                            <tspan x={cx} dy="-0.7em" fontSize={12} fill="var(--muted-foreground)">
                              Tổng
                            </tspan>
                            <tspan
                              x={cx}
                              dy="1.5em"
                              fontSize={18}
                              fontWeight={700}
                              fill="var(--foreground)"
                            >
                              {fmtVndShort(pieTotal)}
                            </tspan>
                          </text>
                        );
                      }}
                    />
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
                ({attention.total})
              </span>
            </>
          }
        >
          <CommonTable<DashboardAttentionItem>
            rowKey={(r) => `${r.warehouseId}:${r.skuId}`}
            columns={ATTENTION_COLUMNS}
            data={attention.items}
            pageSize={5}
            minWidth={700}
            minHeight={0}
            emptyText="Tồn kho đang ổn"
            emptyHint="Chưa có mã hàng nào hết hoặc sắp hết."
          />
        </Panel>
      </div>
    </>
  );
}
