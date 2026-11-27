import { useRef, useState, useMemo } from "react";
import { CreditCard, QrCode } from "lucide-react";
import { SubHeader, CommonTable, FilterBar, type CommonTableHandle, type FilterField, type FilterValues, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useWorkspace } from "@/components/app/workspace";
import { api, PosPaymentMethod, PosPaymentStatus } from "@/lib/admin-api";
import { pageOf } from "@/lib/paged";

export interface PaymentItemRow {
  id: string;
  orderId: string;
  orderCode: string;
  warehouseId: string;
  warehouseName: string;
  method: string;
  amount: number;
  status: string;
  referenceCode: string | null;
  failureReason: string | null;
  attemptedAt: string;
  cashierName: string;
}

const METHOD_LABELS: Record<string, { label: string; icon: typeof CreditCard }> = {
  [PosPaymentMethod.Qr]: { label: "QR Ví điện tử", icon: QrCode },
  [PosPaymentMethod.Card]: { label: "Thẻ ngân hàng", icon: CreditCard },
};

const STATUS_LABELS: Record<string, string> = {
  [PosPaymentStatus.Success]: "Thành công",
  [PosPaymentStatus.Failed]: "Bị từ chối",
  [PosPaymentStatus.Cancelled]: "Đã hủy",
  [PosPaymentStatus.Pending]: "Đang xử lý",
};

export interface PosPaymentsPageProps {
  embedded?: boolean;
}

export function PosPaymentsPage({ embedded = false }: PosPaymentsPageProps = {}) {
  const { warehouse } = useWorkspace();
  const activeWarehouseId = warehouse !== "all" ? warehouse : "";

  const table = useRef<CommonTableHandle<PaymentItemRow>>(null);
  const [filters, setFilters] = useState<FilterValues>({});

  const filterFields = useMemo<FilterField[]>(() => [
    {
      key: "q",
      label: "Tìm kiếm",
      type: "text",
      placeholder: "Mã đơn hàng, mã tham chiếu thẻ/QR...",
      className: "w-80",
    },
    {
      key: "method",
      label: "Phương thức",
      type: "select",
      options: [
        { value: "all", label: "Tất cả phương thức" },
        { value: PosPaymentMethod.Qr, label: "QR Ví điện tử" },
        { value: PosPaymentMethod.Card, label: "Thẻ ngân hàng" },
      ],
    },
    {
      key: "status",
      label: "Trạng thái",
      type: "select",
      options: [
        { value: "all", label: "Tất cả trạng thái" },
        { value: PosPaymentStatus.Success, label: "Thành công" },
        { value: PosPaymentStatus.Failed, label: "Bị từ chối" },
        { value: PosPaymentStatus.Cancelled, label: "Đã hủy" },
        { value: PosPaymentStatus.Pending, label: "Đang xử lý" },
      ],
    },
  ], []);

  const columns: TableColumn<PaymentItemRow>[] = [
    {
      key: "attemptedAt",
      title: "Thời gian",
      render: (r) => (
        <span className="text-xs text-muted-foreground">
          {new Date(r.attemptedAt).toLocaleString("vi-VN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </span>
      ),
    },
    {
      key: "orderCode",
      title: "Mã đơn hàng",
      primary: true,
      allowCopy: true,
      render: (r) => <span className="font-mono font-medium text-primary">{r.orderCode}</span>,
    },
    {
      key: "warehouseName",
      title: "Cửa hàng",
      render: (r) => <span className="text-xs text-slate-700">{r.warehouseName}</span>,
    },
    {
      key: "method",
      title: "Phương thức",
      render: (r) => {
        const item = METHOD_LABELS[r.method] || { label: r.method, icon: CreditCard };
        const Icon = item.icon;
        return (
          <div className="flex items-center gap-1.5 text-xs text-slate-800">
            <Icon className="size-3.5 text-slate-500" />
            <span>{item.label}</span>
          </div>
        );
      },
    },
    {
      key: "amount",
      title: "Số tiền",
      render: (r) => (
        <span className="font-semibold text-slate-900">
          {new Intl.NumberFormat("vi-VN").format(r.amount)} ₫
        </span>
      ),
    },
    {
      key: "status",
      title: "Trạng thái",
      render: (r) => {
        const label = STATUS_LABELS[r.status] || r.status;
        return <StatusBadge status={label} />;
      },
    },
    {
      key: "referenceCode",
      title: "Mã giao dịch / Thẻ",
      render: (r) =>
        r.referenceCode ? (
          <span className="font-mono text-xs text-slate-700 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
            {r.referenceCode}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "failureReason",
      title: "Ghi chú lỗi",
      render: (r) =>
        r.failureReason ? (
          <span className="text-xs text-destructive font-medium">{r.failureReason}</span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "cashierName",
      title: "Thu ngân",
      render: (r) => <span className="text-xs text-slate-700">{r.cashierName}</span>,
    },
  ];

  return (
    <>
      {!embedded && (
        <SubHeader
          title="Nhật ký thanh toán POS"
          description="Theo dõi và đối soát toàn bộ các lần quét mã QR ví điện tử và quẹt thẻ ngân hàng tại quầy POS"
          icon={<CreditCard className="size-5.5 text-white" />}
          actions={[]}
        />
      )}

      <Panel>
        <FilterBar filters={filterFields} onSearch={setFilters} />
        <CommonTable<PaymentItemRow>
          ref={table}
          rowKey="id"
          columns={columns}
          params={{ ...filters, warehouseId: activeWarehouseId }}
          minWidth={1040}
          fetcher={async (req) => {
            const r = req as Record<string, any>;
            const p = pageOf(req);
            const params = new URLSearchParams();
            params.set("page", String(p.page));
            params.set("pageSize", String(p.pageSize));
            if (typeof r["q"] === "string" && r["q"].trim()) params.set("q", r["q"].trim());
            if (typeof r["method"] === "string" && r["method"] !== "all") params.set("method", r["method"]);
            if (typeof r["status"] === "string" && r["status"] !== "all") params.set("status", r["status"]);
            if (activeWarehouseId) params.set("warehouseId", activeWarehouseId);

            const res = await api<{ items: PaymentItemRow[]; total: number; page: number; pageSize: number }>(
              `/pos/payments?${params.toString()}`
            );
            return { totalCount: res.total, items: res.items };
          }}
        />
      </Panel>
    </>
  );
}
