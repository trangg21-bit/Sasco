import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  categories,
  departments,
  issueReasons,
  products,
  productBySku,
  suppliers,
  users,
  warehouses,
  type VoucherLine,
  type VoucherStatus,
} from "@/data/mock";
import { fmtNum, fmtVnd, todayVN } from "@/lib/format";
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

const Field = ({
  label,
  children,
  required,
  error,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean | undefined;
  error?: string | undefined;
}) => (
  <div className="space-y-1.5">
    <Label className="text-xs font-medium text-muted-foreground">
      {label}
      {required && <span className="text-destructive"> *</span>}
    </Label>
    {children}
    {error && <p className="text-xs text-destructive">{error}</p>}
  </div>
);

function Pick({
  value,
  onChange,
  placeholder,
  options,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  options: { value: string; label: string }[];
  invalid?: boolean | undefined;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={invalid ? "border-destructive" : ""} aria-invalid={invalid}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const whOpts = warehouses.map((w) => ({ value: w.code, label: w.name }));
const toOpts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));

export function VoucherDialog({
  kind,
  open,
  onOpenChange,
  presetSku,
  onSaved,
}: {
  kind: VoucherKind;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  presetSku?: string | undefined;
  onSaved?: ((d: VoucherDraft) => void) | undefined;
}) {
  const { warehouse: wsWarehouse } = useWorkspace();
  const blank = () => ({
    warehouse: wsWarehouse !== "all" ? wsWarehouse : "",
    to: "",
    supplier: "",
    reason: "",
    receiver: "",
    owner: "",
    period: "Tháng 11/2026",
    scope: "Tất cả nhóm hàng",
    date: todayVN(),
    note: "",
    lines: [{ sku: presetSku ?? "", qty: 0 }] as VoucherLine[],
  });
  const [f, setF] = useState(blank);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (open) {
      setF(blank());
      setTried(false);
    }
  }, [open, presetSku]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof ReturnType<typeof blank>>(k: K, v: ReturnType<typeof blank>[K]) =>
    setF((s) => ({ ...s, [k]: v }));
  const setLine = (i: number, patch: Partial<VoucherLine>) =>
    set(
      "lines",
      f.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)),
    );

  const errors: Partial<
    Record<"warehouse" | "supplier" | "reason" | "receiver" | "to" | "owner" | "lines", string>
  > = {};
  if (!f.warehouse) errors.warehouse = "Chọn kho";
  if (kind === "nhap" && !f.supplier) errors.supplier = "Chọn nhà cung cấp";
  if (kind === "xuat" && !f.reason) errors.reason = "Chọn lý do xuất";
  if (kind === "xuat" && !f.receiver) errors.receiver = "Chọn đơn vị nhận";
  if (kind === "dieu-chuyen" && !f.to) errors.to = "Chọn kho đến";
  if (kind === "dieu-chuyen" && f.to && f.to === f.warehouse)
    errors.to = "Kho đến phải khác kho đi";
  if ((kind === "dieu-chuyen" || kind === "kiem-ke") && !f.owner)
    errors.owner = "Chọn người phụ trách";
  const validLines = f.lines.filter((l) => l.sku && l.qty > 0);
  if (kind !== "kiem-ke" && validLines.length === 0)
    errors.lines = "Thêm ít nhất một mã hàng với số lượng lớn hơn 0";
  const e = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  const totalQty = validLines.reduce((s, l) => s + l.qty, 0);
  const totalValue = validLines.reduce((s, l) => s + l.qty * productBySku(l.sku).price, 0);

  const save = (status: VoucherStatus) => {
    setTried(true);
    if (Object.keys(errors).length) {
      toast.error("Vui lòng kiểm tra các trường bắt buộc");
      return;
    }
    onSaved?.({ kind, status, ...f, lines: validLines });
    onOpenChange(false);
    const label = kind === "kiem-ke" ? "Kỳ kiểm kê" : "Phiếu";
    toast.success(status === "Nháp" ? `${label} đã được lưu nháp` : `${label} đã gửi duyệt`, {
      description:
        kind === "kiem-ke"
          ? `${warehouses.find((w) => w.code === f.warehouse)?.name} · ${f.period}`
          : `${validLines.length} mã hàng · ${fmtNum(totalQty)} đơn vị`,
    });
  };

  const people = users.filter((u) => u.active).map((u) => u.name);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 p-0">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base">{meta[kind].title}</DialogTitle>
          <DialogDescription>{meta[kind].desc}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-3 gap-4">
            <Field
              label={kind === "dieu-chuyen" ? "Kho đi" : kind === "nhap" ? "Kho nhận" : "Kho"}
              required
              error={e("warehouse")}
            >
              <Pick
                value={f.warehouse}
                onChange={(v) => set("warehouse", v)}
                placeholder="Chọn kho"
                options={whOpts}
                invalid={!!e("warehouse")}
              />
            </Field>
            {kind === "nhap" && (
              <Field label="Nhà cung cấp" required error={e("supplier")}>
                <Pick
                  value={f.supplier}
                  onChange={(v) => set("supplier", v)}
                  placeholder="Chọn nhà cung cấp"
                  options={toOpts(
                    suppliers.filter((s) => s.status === "Đang hợp tác").map((s) => s.name),
                  )}
                  invalid={!!e("supplier")}
                />
              </Field>
            )}
            {kind === "xuat" && (
              <Field label="Lý do xuất" required error={e("reason")}>
                <Pick
                  value={f.reason}
                  onChange={(v) => set("reason", v)}
                  placeholder="Chọn lý do"
                  options={toOpts(issueReasons)}
                  invalid={!!e("reason")}
                />
              </Field>
            )}
            {kind === "dieu-chuyen" && (
              <Field label="Kho đến" required error={e("to")}>
                <Pick
                  value={f.to}
                  onChange={(v) => set("to", v)}
                  placeholder="Chọn kho đến"
                  options={whOpts}
                  invalid={!!e("to")}
                />
              </Field>
            )}
            {kind === "kiem-ke" && (
              <Field label="Kỳ kiểm kê" required>
                <Pick
                  value={f.period}
                  onChange={(v) => set("period", v)}
                  placeholder="Chọn kỳ"
                  options={toOpts(["Tháng 11/2026", "Quý IV/2026", "Đột xuất"])}
                />
              </Field>
            )}
            <Field
              label={
                kind === "dieu-chuyen"
                  ? "Ngày điều chuyển"
                  : kind === "kiem-ke"
                    ? "Hạn hoàn thành"
                    : "Ngày chứng từ"
              }
              required
            >
              <Input
                value={f.date}
                onChange={(ev) => set("date", ev.target.value)}
                placeholder="dd/mm/yyyy"
                className="num"
              />
            </Field>
            {kind === "xuat" && (
              <Field label="Bộ phận / đơn vị nhận" required error={e("receiver")}>
                <Pick
                  value={f.receiver}
                  onChange={(v) => set("receiver", v)}
                  placeholder="Chọn đơn vị"
                  options={toOpts(departments)}
                  invalid={!!e("receiver")}
                />
              </Field>
            )}
            {(kind === "dieu-chuyen" || kind === "kiem-ke") && (
              <Field label="Người phụ trách" required error={e("owner")}>
                <Pick
                  value={f.owner}
                  onChange={(v) => set("owner", v)}
                  placeholder="Chọn người"
                  options={toOpts(people)}
                  invalid={!!e("owner")}
                />
              </Field>
            )}
            {kind === "kiem-ke" && (
              <Field label="Phạm vi">
                <Pick
                  value={f.scope}
                  onChange={(v) => set("scope", v)}
                  placeholder="Phạm vi"
                  options={toOpts(["Tất cả nhóm hàng", ...categories])}
                />
              </Field>
            )}
          </div>

          {kind !== "kiem-ke" && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">Chi tiết hàng hóa</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => set("lines", [...f.lines, { sku: "", qty: 0 }])}
                >
                  <Plus className="size-4" />
                  Thêm dòng
                </Button>
              </div>
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="w-10 px-3 py-2 text-left font-semibold">#</th>
                      <th className="px-3 py-2 text-left font-semibold">Mã hàng / Tên hàng</th>
                      <th className="w-20 px-3 py-2 text-left font-semibold">ĐVT</th>
                      <th className="w-28 px-3 py-2 text-right font-semibold">Số lượng</th>
                      <th className="w-36 px-3 py-2 text-right font-semibold">Thành tiền</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {f.lines.map((l, i) => {
                      const p = l.sku ? productBySku(l.sku) : null;
                      return (
                        <tr key={i} className="border-t border-border">
                          <td className="num px-3 py-2 text-muted-foreground">{i + 1}</td>
                          <td className="px-3 py-2">
                            <Select value={l.sku} onValueChange={(v) => setLine(i, { sku: v })}>
                              <SelectTrigger className="h-8">
                                <SelectValue placeholder="Chọn mã hàng" />
                              </SelectTrigger>
                              <SelectContent>
                                {products
                                  .filter((x) => x.active !== "Ngừng kinh doanh")
                                  .map((x) => (
                                    <SelectItem key={x.sku} value={x.sku}>
                                      <span className="num text-muted-foreground">{x.sku}</span> ·{" "}
                                      {x.name}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{p?.unit ?? "—"}</td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min={0}
                              value={l.qty || ""}
                              onChange={(ev) =>
                                setLine(i, { qty: Math.max(0, Number(ev.target.value)) })
                              }
                              className="num h-8 text-right"
                              placeholder="0"
                            />
                          </td>
                          <td className="num px-3 py-2 text-right">
                            {p && l.qty ? fmtVnd(p.price * l.qty) : "—"}
                          </td>
                          <td className="px-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-destructive"
                              disabled={f.lines.length === 1}
                              onClick={() =>
                                set(
                                  "lines",
                                  f.lines.filter((_, j) => j !== i),
                                )
                              }
                              aria-label="Xóa dòng"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-border bg-muted/40 text-sm">
                    <tr>
                      <td colSpan={3} className="px-3 py-2 font-medium">
                        Tổng cộng
                      </td>
                      <td className="num px-3 py-2 text-right font-semibold">{fmtNum(totalQty)}</td>
                      <td className="num px-3 py-2 text-right font-semibold">
                        {fmtVnd(totalValue)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              {e("lines") && <p className="mt-1.5 text-xs text-destructive">{e("lines")}</p>}
            </div>
          )}

          <Field label="Ghi chú">
            <Textarea
              value={f.note}
              onChange={(ev) => set("note", ev.target.value)}
              rows={2}
              placeholder="Ví dụ: số hóa đơn, số tờ khai hải quan, chuyến bay…"
            />
          </Field>
        </div>
        <DialogFooter className="border-t border-border px-6 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button variant="outline" onClick={() => save("Nháp")}>
            Lưu nháp
          </Button>
          <Button onClick={() => save(kind === "kiem-ke" ? "Đang kiểm" : "Chờ duyệt")}>
            {kind === "kiem-ke" ? "Bắt đầu kiểm kê" : "Gửi duyệt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
