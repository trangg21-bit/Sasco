import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { productBySku, type VoucherLine, type VoucherStatus } from "@/data/mock";
import { fmtNum, fmtVnd } from "@/lib/format";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./StatusBadge";

const flow: VoucherStatus[] = ["Nháp", "Chờ duyệt", "Đã duyệt", "Hoàn tất"];
function Timeline({ status }: { status: VoucherStatus }) {
  const steps =
    status === "Đang vận chuyển"
      ? (["Nháp", "Chờ duyệt", "Đã duyệt", "Đang vận chuyển", "Hoàn tất"] as VoucherStatus[])
      : status === "Đang kiểm"
        ? (["Đang kiểm", "Chờ duyệt", "Đã duyệt", "Hoàn tất"] as VoucherStatus[])
        : flow;
  const idx = status === "Đã hủy" ? -1 : steps.indexOf(status);
  return (
    <div>
      <p className="mb-3 text-sm font-semibold">Tiến trình duyệt</p>
      {status === "Đã hủy" ? (
        <p className="flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-destructive">
          <X className="size-4" />
          Phiếu đã bị hủy
        </p>
      ) : (
        <ol className="space-y-0">
          {steps.map((s, i) => {
            const done = i < idx || (i === idx && s === "Hoàn tất"),
              cur = i === idx && !done;
            return (
              <li key={s} className="relative flex gap-3 pb-4 last:pb-0">
                {i < steps.length - 1 && (
                  <span
                    className={cn(
                      "absolute left-[11px] top-6 h-[calc(100%-16px)] w-0.5 rounded-full",
                      i < idx ? "bg-primary" : "bg-border",
                    )}
                    aria-hidden
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold",
                    done
                      ? "bg-primary text-primary-foreground"
                      : cur
                        ? "bg-warning-soft text-warning ring-2 ring-warning"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <div className="pt-0.5">
                  <p
                    className={cn(
                      "text-sm",
                      cur || done ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {s}
                  </p>
                  {cur && <p className="text-xs text-warning">Bước hiện tại</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function DetailSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  status,
  fields,
  lines,
  onStatusChange,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  subtitle?: string | undefined;
  status?: VoucherStatus | undefined;
  fields: [string, ReactNode][];
  lines?: VoucherLine[] | undefined;
  onStatusChange?: ((s: VoucherStatus) => void) | undefined;
  children?: ReactNode;
}) {
  const act = (s: VoucherStatus, msg: string) => {
    onStatusChange?.(s);
    toast.success(msg, { description: title });
    onOpenChange(false);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b border-border px-6 py-4 text-left">
          <div className="flex items-center gap-3">
            <SheetTitle className="num text-base">{title}</SheetTitle>
            {status && <StatusBadge status={status} />}
          </div>
          {subtitle && <SheetDescription>{subtitle}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            {fields.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {status && <Timeline status={status} />}
          {lines && (
            <div>
              <p className="mb-2 text-sm font-semibold">Chi tiết hàng hóa</p>
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Hàng hóa</th>
                      <th className="px-3 py-2 text-right font-medium">SL</th>
                      <th className="px-3 py-2 text-right font-medium">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => {
                      const p = productBySku(l.sku);
                      return (
                        <tr key={l.sku} className="border-t border-border">
                          <td className="px-3 py-2">
                            <p className="font-medium">{p.name}</p>
                            <p className="num text-xs text-muted-foreground">{p.sku}</p>
                          </td>
                          <td className="num px-3 py-2 text-right">
                            {fmtNum(l.qty)} <span className="text-muted-foreground">{p.unit}</span>
                          </td>
                          <td className="num px-3 py-2 text-right">{fmtVnd(l.qty * p.price)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {children}
        </div>
        {onStatusChange && status && (
          <div className="flex justify-end gap-2 border-t border-border px-6 py-3">
            {status === "Nháp" && (
              <>
                <Button variant="outline" onClick={() => act("Đã hủy", "Đã hủy phiếu")}>
                  Hủy phiếu
                </Button>
                <Button onClick={() => act("Chờ duyệt", "Đã gửi duyệt")}>Gửi duyệt</Button>
              </>
            )}
            {status === "Chờ duyệt" && (
              <>
                <Button variant="outline" onClick={() => act("Nháp", "Đã trả phiếu về nháp")}>
                  Từ chối
                </Button>
                <Button onClick={() => act("Đã duyệt", "Đã duyệt phiếu")}>Duyệt phiếu</Button>
              </>
            )}
            {status === "Đã duyệt" && (
              <Button onClick={() => act("Hoàn tất", "Đã ghi sổ kho, phiếu hoàn tất")}>
                Hoàn tất & ghi sổ
              </Button>
            )}
            {status === "Đang vận chuyển" && (
              <Button onClick={() => act("Hoàn tất", "Kho đến đã xác nhận nhận hàng")}>
                Xác nhận đã nhận
              </Button>
            )}
            {status === "Đang kiểm" && (
              <Button onClick={() => act("Chờ duyệt", "Đã chốt số liệu kiểm kê")}>
                Chốt số liệu
              </Button>
            )}
            {(status === "Hoàn tất" || status === "Đã hủy") && (
              <Button variant="outline" onClick={() => toast("Đang chuẩn bị bản in phiếu (mẫu)")}>
                In phiếu
              </Button>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
