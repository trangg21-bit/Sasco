import { createFileRoute } from "@tanstack/react-router";
import {
  FileSpreadsheet,
  FileText,
  Wallet,
  Warehouse,
  ArrowDownToLine,
  ArrowUpFromLine,
} from "lucide-react";
import { KpiCard, KpiRow, Progress } from "@/components/app/KpiCard";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import {
  DataTable,
  FilterSelect,
  SearchButton,
  Th,
  useAppliedFilters,
  ResetFilters,
} from "@/components/app/table-kit";
import { categories, issues, receipts, stock, warehouses } from "@/data/mock";
import { fmtNum, fmtVnd, fmtVndShort } from "@/lib/format";

export const Route = createFileRoute("/bao-cao")({
  head: () => ({
    meta: [
      { title: "Báo cáo · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Báo cáo giá trị tồn kho theo kho, nhóm hàng và tổng hợp nhập xuất SASCO.",
      },
      { property: "og:title", content: "Báo cáo · SASCO Quản lý kho" },
      {
        property: "og:description",
        content: "Báo cáo giá trị tồn kho theo kho, nhóm hàng và tổng hợp nhập xuất SASCO.",
      },
    ],
  }),
  component: ReportsPage,
});

const reportList = [
  { name: "Báo cáo nhập – xuất – tồn", desc: "Tổng hợp theo mã hàng trong kỳ" },
  { name: "Thẻ kho chi tiết", desc: "Phát sinh từng chứng từ theo mã hàng" },
  { name: "Hàng dưới mức tồn tối thiểu", desc: "Danh sách đề xuất bổ sung" },
  { name: "Chênh lệch kiểm kê", desc: "Kết quả đối chiếu theo kỳ kiểm kê" },
];

function ReportsPage() {
  const f = useAppliedFilters({ period: "all" });
  const byWh = warehouses.map((w) => {
    const s = stock.filter((x) => x.warehouse === w.code);
    return {
      w,
      skus: s.length,
      value: s.reduce((a, b) => a + b.value, 0),
      low: s.filter((x) => x.status !== "Đủ hàng").length,
      inQty: receipts
        .filter((r) => r.warehouse === w.code && r.status === "Hoàn tất")
        .reduce((a, b) => a + b.totalQty, 0),
      outQty: issues
        .filter((r) => r.warehouse === w.code && r.status === "Hoàn tất")
        .reduce((a, b) => a + b.totalQty, 0),
    };
  });
  const total = byWh.reduce((a, b) => a + b.value, 0);
  const byCat = categories
    .map((c) => ({
      c,
      value: stock.filter((s) => s.category === c).reduce((a, b) => a + b.value, 0),
    }))
    .sort((a, b) => b.value - a.value);

  return (
    <>
      <PageHeader
        title="Báo cáo"
        description="Số liệu tổng hợp phục vụ kế toán kho và ban điều hành."
        actions={
          <>
            <FilterSelect
              value={f.draft.period}
              onChange={(v) => f.set("period", v)}
              options={[{ value: "10", label: "Tháng 10/2026" }]}
              allLabel="Tháng 11/2026"
              className="w-44"
            />
            <SearchButton onClick={f.apply} dirty={f.dirty} />
            <ResetFilters onClick={f.reset} disabled={!f.hasApplied} />
            <Button
              onClick={() =>
                toast.success("Đã xuất file Excel", { description: "BaoCaoTonKho_T11-2026.xlsx" })
              }
            >
              <FileSpreadsheet className="size-4" />
              Xuất Excel
            </Button>
          </>
        }
      />
      <KpiRow>
        <KpiCard
          icon={Wallet}
          label="Tổng giá trị tồn"
          value={fmtVndShort(total)}
          change={4.2}
          hint="so với tháng trước"
        />
        <KpiCard
          icon={Warehouse}
          label="Số mã đang tồn"
          value={fmtNum(byWh.reduce((a, b) => a + b.skus, 0))}
          hint={`tại ${warehouses.length} kho`}
          tone="success"
        />
        <KpiCard
          icon={ArrowDownToLine}
          label="Nhập hoàn tất"
          value={fmtNum(byWh.reduce((a, b) => a + b.inQty, 0))}
          change={8.5}
          hint="so với tháng trước"
        />
        <KpiCard
          icon={ArrowUpFromLine}
          label="Xuất hoàn tất"
          value={fmtNum(byWh.reduce((a, b) => a + b.outQty, 0))}
          change={-3.1}
          hint="so với tháng trước"
          tone="warning"
        />
      </KpiRow>
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Giá trị tồn và nhập – xuất theo kho">
          <DataTable minWidth={720}>
            <thead>
              <tr>
                <Th>Kho</Th>
                <Th align="right">Số mã tồn</Th>
                <Th align="right">Cần bổ sung</Th>
                <Th align="right">Nhập hoàn tất</Th>
                <Th align="right">Xuất hoàn tất</Th>
                <Th align="right">Giá trị tồn</Th>
                <Th align="right">Tỷ trọng</Th>
              </tr>
            </thead>
            <tbody>
              {byWh.map((r) => (
                <tr key={r.w.code}>
                  <td className="font-medium">{r.w.name}</td>
                  <td className="num text-right">{r.skus}</td>
                  <td
                    className={
                      "num text-right " +
                      (r.low ? "font-semibold text-warning" : "text-muted-foreground")
                    }
                  >
                    {r.low}
                  </td>
                  <td className="num text-right">{fmtNum(r.inQty)}</td>
                  <td className="num text-right">{fmtNum(r.outQty)}</td>
                  <td className="num text-right font-medium">{fmtVnd(r.value)}</td>
                  <td className="num text-right text-muted-foreground">
                    {((r.value / total) * 100).toFixed(1).replace(".", ",")}%
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td>Tổng cộng</td>
                <td className="num text-right">{byWh.reduce((a, b) => a + b.skus, 0)}</td>
                <td className="num text-right">{byWh.reduce((a, b) => a + b.low, 0)}</td>
                <td className="num text-right">{fmtNum(byWh.reduce((a, b) => a + b.inQty, 0))}</td>
                <td className="num text-right">{fmtNum(byWh.reduce((a, b) => a + b.outQty, 0))}</td>
                <td className="num text-right">{fmtVnd(total)}</td>
                <td className="num text-right">100%</td>
              </tr>
            </tbody>
          </DataTable>
        </Panel>
        <Panel title="Giá trị tồn theo nhóm hàng">
          <ul className="space-y-4 px-5 pb-5 pt-1">
            {byCat.map((r) => (
              <li key={r.c}>
                <div className="flex justify-between text-sm">
                  <span>{r.c}</span>
                  <span className="num font-medium">{fmtVnd(r.value)}</span>
                </div>
                <Progress className="mt-2" value={(r.value / total) * 100} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel className="mt-6" title="Mẫu báo cáo">
        <ul className="grid grid-cols-2 divide-border xl:grid-cols-4">
          {reportList.map((r) => (
            <li
              key={r.name}
              className="flex items-start gap-3 border-border p-4 [&:not(:last-child)]:border-r"
            >
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                <FileText className="size-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium">{r.name}</p>
                <p className="text-xs text-muted-foreground">{r.desc}</p>
                <button
                  className="mt-2 text-xs font-medium text-primary hover:underline"
                  onClick={() =>
                    toast.success(`Đang tạo ${r.name.toLowerCase()}`, {
                      description: "File sẽ có trong mục Tải xuống sau ít phút",
                    })
                  }
                >
                  Tạo báo cáo
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
