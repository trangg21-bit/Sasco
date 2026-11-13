import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { displayDate, toISODate } from "@/components/common/DateField";
import type { FormConfig, FormField, FormValues } from "@/components/common/FormSidebar";
import { categories, departments, issueReasons, products, productBySku, suppliers, users, warehouses, type VoucherLine, type VoucherStatus } from "@/data/mock";
import { fmtNum, fmtVnd } from "@/lib/format";
import { useWorkspace } from "./workspace";

export type VoucherKind = "nhap" | "xuat" | "dieu-chuyen" | "kiem-ke";
export type VoucherDraft = {
  kind: VoucherKind;
  status: VoucherStatus;
  warehouse: string;
  to?: string;
  supplier?: string;
  reason?: string;
  receiver?: string;
  owner?: string;
  period?: string;
  scope?: string;
  date: string;
  lines: VoucherLine[];
  note: string;
};

const meta: Record<VoucherKind, { title: string; desc: string }> = {
  nhap: {
    title: "Tạo phiếu nhập kho",
    desc: "Ghi nhận hàng nhận từ nhà cung cấp hoặc bếp trung tâm.",
  },
  xuat: {
    title: "Tạo phiếu xuất kho",
    desc: "Xuất hàng cho quầy bán, phòng chờ hoặc mục đích nội bộ.",
  },
  "dieu-chuyen": {
    title: "Tạo phiếu điều chuyển",
    desc: "Chuyển hàng giữa các kho trong hệ thống SASCO.",
  },
  "kiem-ke": {
    title: "Tạo kỳ kiểm kê",
    desc: "Lập kế hoạch kiểm đếm tồn kho thực tế tại một kho.",
  },
};

const whOpts = warehouses.map((w) => ({ value: w.code, label: w.name }));
const toOpts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Dòng chưa chọn mã hàng hoặc số lượng ≤ 0 không tính */
const ignoreLine = (l: FormValues) => !l["sku"] || !(Number(l["qty"]) > 0);
const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);
const lineValue = (l: FormValues) => Number(l["qty"]) * (l["sku"] ? productBySku(String(l["sku"])).price : 0);

const linesField = (presetSku: string | undefined): FormField => ({
  key: "lines", type: "array", label: "Chi tiết hàng hóa", required: true,
  defaultValue: [{ sku: presetSku ?? "", qty: null }],
  validation: { errorMessage: "Thêm ít nhất một mã hàng với số lượng lớn hơn 0" },
  arrayConfig: {
    variant: "table", minItems: 1, addLabel: "Thêm dòng", defaultItem: { sku: "", qty: null }, ignoreRow: ignoreLine,
    totals: { qty: (rows) => fmtNum(sum(rows, (l) => Number(l["qty"]))), amount: (rows) => fmtVnd(sum(rows, lineValue)) },
    fields: [
      { key: "sku", type: "select", label: "Mã hàng / Tên hàng", placeholder: "Chọn mã hàng", searchable: true,
        options: products.filter((x) => x.active !== "Ngừng kinh doanh").map((x) => ({ value: x.sku, label: `${x.sku} · ${x.name}` })) },
      { key: "unit", type: "template", label: "ĐVT", width: "5rem",
        render: ({ values }) => <span className="text-muted-foreground">{values["sku"] ? productBySku(String(values["sku"])).unit : "—"}</span> },
      { key: "qty", type: "number", label: "Số lượng", placeholder: "0", width: "7rem", align: "right", validation: { min: 0 } },
      { key: "amount", type: "template", label: "Thành tiền", width: "9rem", align: "right",
        render: ({ values }) => <span className="num">{values["sku"] && Number(values["qty"]) > 0 ? fmtVnd(lineValue(values)) : "—"}</span> },
    ],
  },
});

/** Hộp thoại tạo phiếu nhập / xuất / điều chuyển / kỳ kiểm kê — dựng từ FormDialog dùng chung. */
export function VoucherDialog({ kind, open, onOpenChange, presetSku, onSaved }: {
  kind: VoucherKind; open: boolean; onOpenChange: (o: boolean) => void; presetSku?: string | undefined; onSaved?: ((d: VoucherDraft) => void) | undefined;
}) {
  const { warehouse: wsWarehouse } = useWorkspace();
  const people = users.filter((u) => u.active).map((u) => u.name);

  const fields: FormField[] = [
    { key: "warehouse", type: "select", label: kind === "dieu-chuyen" ? "Kho đi" : kind === "nhap" ? "Kho nhận" : "Kho", required: true, placeholder: "Chọn kho",
      options: whOpts, defaultValue: wsWarehouse !== "all" ? wsWarehouse : "", validation: { errorMessage: "Chọn kho" } },
    ...(kind === "nhap" ? [{ key: "supplier", type: "select", label: "Nhà cung cấp", required: true, placeholder: "Chọn nhà cung cấp", validation: { errorMessage: "Chọn nhà cung cấp" },
      options: toOpts(suppliers.filter((s) => s.status === "Đang hợp tác").map((s) => s.name)) } satisfies FormField] : []),
    ...(kind === "xuat" ? [{ key: "reason", type: "select", label: "Lý do xuất", required: true, placeholder: "Chọn lý do", options: toOpts(issueReasons), validation: { errorMessage: "Chọn lý do xuất" } } satisfies FormField] : []),
    ...(kind === "dieu-chuyen" ? [{ key: "to", type: "select", label: "Kho đến", required: true, placeholder: "Chọn kho đến", options: whOpts,
      validation: { errorMessage: "Chọn kho đến", custom: (v, all) => (v && v === all["warehouse"] ? "Kho đến phải khác kho đi" : null) } } satisfies FormField] : []),
    ...(kind === "kiem-ke" ? [{ key: "period", type: "select", label: "Kỳ kiểm kê", required: true, placeholder: "Chọn kỳ", defaultValue: "Tháng 11/2026",
      options: toOpts(["Tháng 11/2026", "Quý IV/2026", "Đột xuất"]) } satisfies FormField] : []),
    { key: "date", type: "date", label: kind === "dieu-chuyen" ? "Ngày điều chuyển" : kind === "kiem-ke" ? "Hạn hoàn thành" : "Ngày chứng từ", required: true, defaultValue: toISODate(new Date()) },
    ...(kind === "xuat" ? [{ key: "receiver", type: "select", label: "Bộ phận / đơn vị nhận", required: true, placeholder: "Chọn đơn vị", options: toOpts(departments), validation: { errorMessage: "Chọn đơn vị nhận" } } satisfies FormField] : []),
    ...(kind === "dieu-chuyen" || kind === "kiem-ke" ? [{ key: "owner", type: "select", label: "Người phụ trách", required: true, placeholder: "Chọn người", options: toOpts(people), validation: { errorMessage: "Chọn người phụ trách" } } satisfies FormField] : []),
    ...(kind === "kiem-ke" ? [{ key: "scope", type: "select", label: "Phạm vi", placeholder: "Phạm vi", defaultValue: "Tất cả nhóm hàng", options: toOpts(["Tất cả nhóm hàng", ...categories]) } satisfies FormField] : []),
    ...(kind !== "kiem-ke" ? [linesField(presetSku)] : []),
    { key: "note", type: "textarea", label: "Ghi chú", rows: 2, placeholder: "Ví dụ: số hóa đơn, số tờ khai hải quan, chuyến bay…", layout: { columns: 12 } },
  ];
  const config: FormConfig = { title: meta[kind].title, description: meta[kind].desc, fields };

  const onSubmit = (v: FormValues, action: string) => {
    const status: VoucherStatus = action === "draft" ? "Nháp" : kind === "kiem-ke" ? "Đang kiểm" : "Chờ duyệt";
    const lines = (Array.isArray(v["lines"]) ? (v["lines"] as FormValues[]) : []).map((l): VoucherLine => ({ sku: String(l["sku"]), qty: Number(l["qty"]) }));
    onSaved?.({
      kind, status, warehouse: str(v["warehouse"]), to: str(v["to"]), supplier: str(v["supplier"]), reason: str(v["reason"]), receiver: str(v["receiver"]),
      owner: str(v["owner"]), period: str(v["period"]) || "Tháng 11/2026", scope: str(v["scope"]) || "Tất cả nhóm hàng",
      date: displayDate(str(v["date"])), lines, note: str(v["note"]),
    });
    onOpenChange(false);
    const label = kind === "kiem-ke" ? "Kỳ kiểm kê" : "Phiếu";
    toast.success(status === "Nháp" ? `${label} đã được lưu nháp` : `${label} đã gửi duyệt`, {
      description: kind === "kiem-ke" ? `${warehouses.find((w) => w.code === v["warehouse"])?.name} · ${str(v["period"])}` : `${lines.length} mã hàng · ${fmtNum(lines.reduce((s, l) => s + l.qty, 0))} đơn vị`,
    });
  };

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} config={config} onSubmit={onSubmit}
      actions={[{ key: "draft", label: "Lưu nháp" }, { key: "submit", label: kind === "kiem-ke" ? "Bắt đầu kiểm kê" : "Gửi duyệt" }]} />
  );
}
