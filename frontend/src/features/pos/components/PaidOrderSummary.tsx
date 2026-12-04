import { BadgeCheck, Clock3, CreditCard, FileText, Plane, Plus, ReceiptText, Store, UserRound, UserRoundCheck } from "lucide-react";
import { ProductThumbnail } from "@/components/app/Avatar";
import { Panel } from "@/components/app/PageHeader";
import { DataTable, Th } from "@/components/app/table-kit";
import { Button } from "@/components/ui/button";
import { PosPaymentMethod, PosPaymentStatus, type SalesOrderView } from "@/lib/admin-api";
import { fmtNum, fmtVnd } from "@/lib/format";

const paymentLabels: Record<string, string> = {
  [PosPaymentMethod.Qr]: "QR",
  [PosPaymentMethod.Card]: "Thẻ ngân hàng",
};

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium" });

export function PaidOrderSummary({ order, onDocument, onNewOrder }: {
  order: SalesOrderView;
  onDocument: (mode: "invoice" | "receipt") => void;
  onNewOrder: () => void;
}) {
  const payment = order.payments.find((attempt) => attempt.status === PosPaymentStatus.Success);
  const totalQuantity = order.lines.reduce((total, line) => total + line.quantity, 0);
  const details = [
    { label: "Cửa hàng", value: order.warehouseName, icon: Store },
    { label: "Thu ngân", value: order.cashierName, icon: UserRoundCheck },
    { label: "Hành khách", value: order.passengerName, icon: UserRound },
    { label: "Chuyến bay", value: [order.flightNumber, order.flightDestination].filter(Boolean).join(" · "), icon: Plane },
    { label: "Phương thức", value: payment && (paymentLabels[payment.method] ?? payment.method), icon: CreditCard },
    { label: "Mã tham chiếu", value: payment?.referenceCode, icon: ReceiptText },
  ];

  return (
    <div className="space-y-5">
      <header className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/70 text-primary ring-1 ring-blue-900/10">
          <ReceiptText className="size-[18px]" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-lg font-semibold leading-tight text-slate-900 sm:text-xl">Kết quả giao dịch</h1>
          <p className="break-all font-mono text-xs text-slate-600 sm:border-l sm:border-slate-300 sm:pl-3">
            {order.code}
          </p>
        </div>
      </header>

      <section aria-label="Tổng đã thanh toán" className="relative isolate overflow-hidden rounded-3xl bg-[#142c59] px-5 py-6 text-white shadow-[0_12px_32px_rgba(24,56,107,0.18)] sm:px-8 sm:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_95%_0%,#286d83_0%,transparent_48%),linear-gradient(120deg,#132850_5%,#1b407c_70%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-48 -z-10 size-112 rounded-full border border-sky-100/15 shadow-[0_0_0_34px_rgba(186,230,253,0.045),0_0_0_68px_rgba(186,230,253,0.035)]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-emerald-300/70 to-transparent" />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/30 bg-emerald-200/10 px-3 py-1 text-xs font-semibold text-emerald-100">
              <BadgeCheck className="size-4" aria-hidden="true" /> Đã thanh toán
            </span>
            <p className="mt-4 text-sm font-medium text-sky-100">Tổng đã thanh toán</p>
            <p className="mt-1 break-words text-[clamp(2.25rem,5vw,3.5rem)] font-bold leading-none tracking-tight tabular-nums">{fmtVnd(order.totalAmount)}</p>
            {order.paidAt && (
              <time dateTime={order.paidAt} className="mt-3 flex items-center gap-1.5 text-xs text-sky-100">
                <Clock3 className="size-3.5" aria-hidden="true" /> {dateTime.format(new Date(order.paidAt))}
              </time>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
            <Button variant="outline" className="border-white/30 bg-white/10 text-white shadow-none hover:bg-white/20 hover:text-white" onClick={() => onDocument("invoice")}>
              <FileText className="size-4" aria-hidden="true" /> In hóa đơn
            </Button>
            <Button variant="outline" className="border-white/30 bg-white/10 text-white shadow-none hover:bg-white/20 hover:text-white" onClick={() => onDocument("receipt")}>
              <ReceiptText className="size-4" aria-hidden="true" /> In biên lai
            </Button>
            <Button className="col-span-2 bg-white font-semibold text-[#153469] shadow-sm hover:bg-sky-50" onClick={onNewOrder}>
              <Plus className="size-4" aria-hidden="true" /> Tạo giao dịch mới
            </Button>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title="Sản phẩm đã mua" action={
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{fmtNum(totalQuantity)} món</span>
        }>
          <DataTable minWidth={515} className="[&_td]:py-3.5">
            <thead>
              <tr>
                <Th>Sản phẩm</Th>
                <Th align="right">Số lượng</Th>
                <Th align="right">Đơn giá</Th>
                <Th align="right">Thành tiền</Th>
              </tr>
            </thead>
            <tbody>
              {order.lines.map((line) => (
                <tr key={line.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <ProductThumbnail name={line.skuName} image={line.productImage}
                        className="m-0 size-11 max-w-none shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{line.skuName}</p>
                        <p className="mt-0.5 break-all font-mono text-xs text-muted-foreground">{line.skuCode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap text-right tabular-nums">{fmtNum(line.quantity)} {line.unit}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{fmtVnd(line.unitPrice)}</td>
                  <td className="whitespace-nowrap text-right font-semibold text-primary tabular-nums">{fmtVnd(line.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Panel>
        <Panel title="Thông tin giao dịch">
          <dl className="grid grid-cols-1 gap-x-6 px-5 py-2 sm:grid-cols-2 xl:grid-cols-1">
            {details.map(({ label, value, icon: Icon }) => (
              <div key={label} className="grid min-w-0 grid-cols-[2.125rem_minmax(0,1fr)] items-center gap-x-3 py-2.5">
                <span className="row-span-2 grid size-[2.125rem] place-items-center rounded-lg bg-slate-100 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="break-words text-sm font-medium">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  );
}
