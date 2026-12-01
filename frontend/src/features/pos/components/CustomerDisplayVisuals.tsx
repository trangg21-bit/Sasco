import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Hash,
  Plane,
  QrCode,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserRound,
} from "lucide-react";
import { ProductThumbnail } from "@/components/app/Avatar";
import { CustomerDisplayLanguage } from "@/constants/pos.constants";
import { PosPassengerType, type SalesOrderView } from "@/lib/admin-api";
import { fmtNum, fmtVnd } from "@/lib/format";
import type { ProviderDisplayInfo } from "../customer-display-sync";

export function QrScanIllustration() {
  return (
    <svg
      viewBox="0 0 220 140"
      className="h-[clamp(64px,11dvh,100px)] w-auto shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Phone body */}
      <rect
        x="26"
        y="14"
        width="74"
        height="114"
        rx="14"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="3"
      />
      <rect x="52" y="21" width="22" height="3.5" rx="1.75" fill="#cbd5e1" />
      {/* Mini QR on phone screen */}
      <g transform="translate(41, 44)">
        <rect x="0" y="0" width="44" height="44" rx="6" fill="#eff6ff" />
        <path
          d="M6 12V6h6M32 6h6v6M6 32v6h6M32 38h6v-6"
          fill="none"
          stroke="#1657CB"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="13" y="13" width="7" height="7" rx="1" fill="#0f172a" />
        <rect x="24" y="13" width="7" height="7" rx="1" fill="#0f172a" />
        <rect x="13" y="24" width="7" height="7" rx="1" fill="#0f172a" />
        <rect x="24" y="24" width="4" height="4" rx="0.5" fill="#1657CB" />
        <rect x="29" y="29" width="3" height="3" rx="0.5" fill="#0f172a" />
      </g>
      {/* Scan bubble */}
      <circle cx="116" cy="44" r="22" fill="#ffffff" stroke="#1657CB" strokeWidth="2.5" />
      <path
        d="M106 38v-3a2 2 0 0 1 2-2h3M121 33h3a2 2 0 0 1 2 2v3M106 50v3a2 2 0 0 0 2 2h3M121 55h3a2 2 0 0 0 2-2v-3"
        fill="none"
        stroke="#1657CB"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line
        x1="106"
        y1="44"
        x2="126"
        y2="44"
        stroke="#1657CB"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Directional arrow toward QR */}
      <path
        d="M126 88h44l-12-11m12 11l-12 11"
        fill="none"
        stroke="#1657CB"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CounterTakeawayIllustration() {
  return (
    <svg
      viewBox="0 0 260 180"
      className="h-[clamp(96px,20dvh,168px)] w-auto shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Counter surface */}
      <rect
        x="20"
        y="54"
        width="220"
        height="106"
        rx="12"
        fill="#f1f5f9"
        stroke="#334155"
        strokeWidth="2.5"
      />
      <line x1="20" y1="128" x2="240" y2="128" stroke="#94a3b8" strokeWidth="2" />
      {/* Customer display stand */}
      <rect
        x="76"
        y="18"
        width="58"
        height="34"
        rx="5"
        fill="#ffffff"
        stroke="#334155"
        strokeWidth="2.5"
      />
      <rect x="101" y="52" width="8" height="14" fill="#64748b" />
      <rect x="91" y="65" width="28" height="5" rx="2.5" fill="#475569" />
      {/* Phone on counter */}
      <rect
        x="92"
        y="76"
        width="26"
        height="40"
        rx="5"
        fill="#ffffff"
        stroke="#1657CB"
        strokeWidth="2.4"
      />
      <rect x="96" y="81" width="18" height="28" rx="2" fill="#dbeafe" />
      {/* Receipt printer slot + highlighted receipt */}
      <rect
        x="64"
        y="122"
        width="44"
        height="30"
        rx="5"
        fill="#ffffff"
        stroke="#1657CB"
        strokeWidth="2.4"
      />
      <rect
        x="74"
        y="114"
        width="24"
        height="18"
        rx="2"
        fill="#ffffff"
        stroke="#334155"
        strokeWidth="2"
      />
      <line
        x1="78"
        y1="120"
        x2="94"
        y2="120"
        stroke="#94a3b8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="78"
        y1="125"
        x2="90"
        y2="125"
        stroke="#94a3b8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Bag / packing tray */}
      <rect
        x="132"
        y="70"
        width="86"
        height="52"
        rx="6"
        fill="#e2e8f0"
        stroke="#64748b"
        strokeWidth="2"
      />
      <path d="M164 70v-6a11 11 0 0 1 22 0v6" fill="none" stroke="#475569" strokeWidth="2.5" />
      {/* Sparkle check */}
      <circle cx="198" cy="40" r="14" fill="#dcfce7" stroke="#16a34a" strokeWidth="2.5" />
      <path
        d="M192 40l4 4 8-9"
        fill="none"
        stroke="#16a34a"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const PASSENGER_LABEL: Record<string, { vi: string; en: string }> = {
  [PosPassengerType.Departure]: { vi: "Xuất cảnh", en: "Departure" },
  [PosPassengerType.Transit]: { vi: "Quá cảnh", en: "Transit" },
  [PosPassengerType.Arrival]: { vi: "Nhập cảnh", en: "Arrival" },
};

export function CustomerOrderSummaryCard({
  order,
  lang,
  compact = false,
}: {
  order: SalesOrderView;
  lang: CustomerDisplayLanguage;
  compact?: boolean;
}) {
  const isEn = lang === CustomerDisplayLanguage.En;
  const totalQty = order.lines.reduce((sum, l) => sum + l.quantity, 0);
  const passengerTypeLabel = order.passengerType
    ? (PASSENGER_LABEL[order.passengerType]?.[lang] ?? order.passengerType)
    : null;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
      {/* Header with passenger & flight */}
      <div
        className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 ${
          compact ? "px-4 py-2.5" : "px-4 py-3 xl:px-5 xl:py-3.5"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#1657CB]/10 text-[#1657CB]">
            <ShoppingBag className="size-4.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {isEn ? "Your Order" : "Thông tin đơn hàng"}
              </h2>
              <span className="rounded-md bg-slate-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {order.code}
              </span>
            </div>
            {(order.passengerName || order.flightNumber) && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600">
                {order.passengerName && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                    <UserRound className="size-3 text-slate-400" />
                    {order.passengerName}
                  </span>
                )}
                {order.flightNumber && (
                  <span className="inline-flex items-center gap-1">
                    <Plane className="size-3 text-[#1657CB]" />
                    <span className="font-semibold text-slate-800">{order.flightNumber}</span>
                    {order.flightDestination && <span>· {order.flightDestination}</span>}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {passengerTypeLabel && (
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1657CB]">
              {passengerTypeLabel}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            <ShieldCheck className="size-3" />
            {isEn ? "Duty Free 0% VAT" : "Miễn thuế 0% VAT"}
          </span>
        </div>
      </div>

      {/* Product lines */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto px-4 xl:px-5 ${compact ? "py-2" : "py-2.5 xl:py-3"}`}
      >
        {order.lines.length === 0 ? (
          <div className="flex h-full min-h-[100px] flex-col items-center justify-center text-center text-slate-400">
            <Sparkles className="mb-2 size-8 text-blue-300" />
            <p className="text-sm font-medium text-slate-600">
              {isEn
                ? "Waiting for cashier to scan items..."
                : "Đang chờ nhân viên quét sản phẩm..."}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {isEn
                ? "Items will appear here automatically."
                : "Danh sách sản phẩm sẽ tự động hiển thị tại đây."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {order.lines.map((line) => (
              <li
                key={line.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ProductThumbnail
                    name={line.skuName}
                    sku={line.skuCode}
                    image={line.productImage}
                    className={
                      compact
                        ? "size-11 max-w-none shrink-0 rounded-xl border border-slate-200 bg-white p-0.5"
                        : "size-14 max-w-none shrink-0 rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs"
                    }
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{line.skuName}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{line.skuCode}</span>
                      {" · "}
                      <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 font-bold text-[#1657CB]">
                        {fmtNum(line.quantity)} {line.unit || (isEn ? "pcs" : "sp")}
                      </span>
                      {" × "}
                      <span className="tabular-nums">{fmtVnd(line.unitPrice)}</span>
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold text-slate-900 tabular-nums">
                    {fmtVnd(line.lineTotal)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Totals footer */}
      <div
        className={`shrink-0 border-t border-slate-200/80 bg-slate-50/90 ${
          compact ? "px-4 py-2.5 space-y-1" : "px-4 py-3 xl:px-5 xl:py-4 space-y-1.5 xl:space-y-2"
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            {isEn
              ? `Subtotal (${fmtNum(totalQty)} ${totalQty === 1 ? "item" : "items"})`
              : `Tổng (${fmtNum(totalQty)} sản phẩm · ${order.lines.length} dòng)`}
          </span>
          <span className="font-semibold text-slate-800 tabular-nums">
            {fmtVnd(order.totalAmount)}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-emerald-700">
          <span>{isEn ? "Duty-Free Tax (VAT)" : "Thuế VAT miễn thuế"}</span>
          <span className="font-semibold">0 ₫</span>
        </div>
        <div
          className={`flex items-baseline justify-between border-t border-dashed border-slate-300 ${
            compact ? "pt-1.5" : "pt-2 xl:pt-2.5"
          }`}
        >
          <span className="text-sm sm:text-base font-bold text-slate-900">
            {isEn ? "Total" : "Tổng cộng"}
          </span>
          <span
            className={`font-black tracking-tight text-[#1657CB] tabular-nums ${
              compact ? "text-xl sm:text-2xl" : "text-2xl xl:text-3xl"
            }`}
          >
            {fmtVnd(order.totalAmount)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function PaymentProviderResultCard({
  amount,
  orderCode,
  info,
  lang,
}: {
  amount: number;
  orderCode: string;
  info: ProviderDisplayInfo;
  lang: CustomerDisplayLanguage;
}) {
  const isEn = lang === CustomerDisplayLanguage.En;
  const formattedTime = info.paidAt
    ? new Date(info.paidAt).toLocaleString(isEn ? "en-GB" : "vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : null;

  const rows: Array<{
    label: string;
    value: string;
    icon: typeof Building2;
    mono?: boolean;
    highlight?: boolean;
  }> = [
    {
      label: isEn ? "Bank / E-Wallet" : "Ngân hàng / Ví điện tử",
      value: info.bankCode ? `${info.bankDisplayName} (${info.bankCode})` : info.bankDisplayName,
      icon: Building2,
      highlight: true,
    },
    {
      label: isEn ? "Payment Channel" : "Phương thức / Kênh",
      value: `${info.channelLabel} · ${info.gatewayLabel}`,
      icon: QrCode,
    },
    {
      label: isEn ? "Amount Paid" : "Số tiền thanh toán",
      value: fmtVnd(amount),
      icon: CreditCard,
      highlight: true,
    },
    ...(info.referenceCode
      ? [
          {
            label: isEn ? "Transaction Ref" : "Mã giao dịch trả về",
            value: info.referenceCode,
            icon: Hash,
            mono: true,
          },
        ]
      : []),
    ...(info.accountMasked
      ? [
          {
            label: isEn ? "Account / Card" : "Tài khoản / Thẻ",
            value: info.accountMasked,
            icon: CreditCard,
            mono: true,
          },
        ]
      : []),
    {
      label: isEn ? "Order Code" : "Mã đơn hàng",
      value: orderCode,
      icon: ReceiptText,
      mono: true,
    },
    ...(formattedTime
      ? [
          {
            label: isEn ? "Confirmed At" : "Thời gian xác nhận",
            value: formattedTime,
            icon: Clock,
          },
        ]
      : []),
  ];

  return (
    <div className="w-full rounded-2xl border border-emerald-200/80 bg-white/95 p-3 sm:p-3.5 xl:p-4 shadow-xs text-left">
      <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
        <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600">
          {isEn ? "Payment & Bank Response" : "Kết quả ngân hàng / ví điện tử trả về"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="size-3" />
          {isEn ? "Confirmed" : "Đã xác nhận"}
        </span>
      </div>
      <dl className="divide-y divide-slate-100 text-xs">
        {rows.map(({ label, value, icon: Icon, mono, highlight }) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0"
          >
            <dt className="flex items-center gap-1.5 text-slate-500 shrink-0">
              <Icon className="size-3.5 text-slate-400" />
              <span>{label}</span>
            </dt>
            <dd
              className={`text-right break-all ${
                highlight ? "font-bold text-[#102855]" : "font-medium text-slate-800"
              } ${mono ? "font-mono text-[11px]" : ""}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function formatDisplayDate(iso?: string | null): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function CustomerPassengerInfoCard({
  order,
  lang,
  isSelectingPayment = false,
}: {
  order: SalesOrderView;
  lang: CustomerDisplayLanguage;
  isSelectingPayment?: boolean;
}) {
  const isEn = lang === CustomerDisplayLanguage.En;
  const passengerTypeLabel = order.passengerType
    ? (PASSENGER_LABEL[order.passengerType]?.[lang] ?? order.passengerType)
    : null;

  const fields = [
    {
      label: isEn ? "Passenger Name" : "Họ và tên hành khách",
      value: order.passengerName || "—",
      highlight: true,
    },
    {
      label: isEn ? "Passport No." : "Số hộ chiếu",
      value: order.passportNumber || "—",
      mono: true,
      highlight: true,
    },
    {
      label: isEn ? "Passport Expiry" : "Hạn hộ chiếu",
      value: formatDisplayDate(order.passportExpiry) || "—",
    },
    {
      label: isEn ? "Nationality" : "Quốc tịch",
      value: order.nationality || "—",
    },
    {
      label: isEn ? "Date of Birth" : "Ngày sinh",
      value: formatDisplayDate(order.dateOfBirth) || "—",
    },
    {
      label: isEn ? "Tax Policy" : "Chính sách thuế",
      value: isEn ? "Duty Free (0% VAT)" : "Miễn thuế (0% VAT)",
      badge: true,
    },
  ];

  return (
    <section className="flex h-full min-h-0 flex-col justify-between overflow-y-auto rounded-3xl border border-slate-200/90 bg-white p-4 xl:p-5 shadow-sm">
      <div className="space-y-3 xl:space-y-4">
        {/* Card header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5 xl:pb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid size-9 xl:size-10 shrink-0 place-items-center rounded-2xl bg-blue-50 text-[#1657CB] border border-blue-100">
              <UserRound className="size-4.5 xl:size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {isEn ? "Passenger & Flight Verification" : "Kiểm tra thông tin khách hàng"}
              </p>
              <h2 className="truncate text-base xl:text-lg font-extrabold text-slate-900">
                {order.passengerName || (isEn ? "Guest Passenger" : "Hành khách")}
              </h2>
            </div>
          </div>
          {passengerTypeLabel && (
            <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#1657CB]">
              {passengerTypeLabel}
            </span>
          )}
        </div>

        {/* Flight Banner */}
        <div className="flex items-center gap-3 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/90 to-sky-50/70 px-3.5 py-2.5 xl:px-4 xl:py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#1657CB] text-white shadow-2xs">
            <Plane className="size-4.5" />
          </span>
          <div className="grid flex-1 grid-cols-2 gap-3 min-w-0">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {isEn ? "Flight No." : "Số hiệu chuyến bay"}
              </p>
              <p className="font-mono text-sm xl:text-base font-black text-[#102855]">
                {order.flightNumber || "—"}
              </p>
            </div>
            <div className="border-l border-blue-200/70 pl-3 min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                {isEn ? "Destination" : "Điểm đến"}
              </p>
              <p className="truncate text-xs xl:text-sm font-bold text-slate-900">
                {order.flightDestination || "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Passport & Personal details */}
        <dl className="grid grid-cols-2 gap-2 xl:gap-2.5">
          {fields.map((f) => (
            <div
              key={f.label}
              className="rounded-xl xl:rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2 xl:px-3.5 xl:py-2.5"
            >
              <dt className="text-[11px] font-medium text-slate-500">{f.label}</dt>
              <dd className="mt-0.5">
                {f.badge ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] xl:text-xs font-bold text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="size-3.5" />
                    {f.value}
                  </span>
                ) : (
                  <span
                    className={`block break-words text-xs xl:text-sm ${
                      f.highlight ? "font-bold text-slate-900" : "font-semibold text-slate-800"
                    } ${f.mono ? "font-mono tracking-wide" : ""}`}
                  >
                    {f.value}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Live status footer */}
      <div className="mt-3 rounded-2xl border border-blue-100 bg-blue-50/60 px-3.5 py-2.5 xl:px-4 xl:py-3 text-xs text-[#102855]">
        <div className="flex items-center gap-2 font-bold">
          <span className="relative flex size-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1657CB] opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-[#1657CB]" />
          </span>
          <span>
            {isSelectingPayment
              ? isEn
                ? "Ready for Payment"
                : "Chuẩn bị thanh toán"
              : order.lines.length > 0
                ? isEn
                  ? "Scanning Items in Progress"
                  : "Đang quét sản phẩm vào đơn"
                : isEn
                  ? "Order Opened · Waiting for Scan"
                  : "Đã mở đơn · Chờ quét sản phẩm"}
          </span>
        </div>
        <p className="mt-1 pl-4.5 text-[11.5px] text-slate-600 leading-relaxed">
          {isSelectingPayment
            ? isEn
              ? "Please verify your details and items. The QR payment code will appear shortly."
              : "Quý khách vui lòng kiểm tra lại thông tin và sản phẩm. Mã QR thanh toán sẽ hiển thị ngay."
            : isEn
              ? "Please verify your passport, flight details, and item quantities on the left."
              : "Quý khách vui lòng đối chiếu thông tin hộ chiếu, chuyến bay và số lượng sản phẩm bên trái."}
        </p>
      </div>
    </section>
  );
}
