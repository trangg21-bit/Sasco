import type { ReactNode } from "react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { productBySku, type VoucherLine, type VoucherStatus } from "@/data/mock";
import { fmtNum, fmtVnd } from "@/lib/format";
import { StatusBadge } from "./StatusBadge";

export function DetailSheet({ open, onOpenChange, title, subtitle, status, fields, lines, onStatusChange, children }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; subtitle?: string | undefined; status?: VoucherStatus | undefined;
  fields: [string, ReactNode][]; lines?: VoucherLine[] | undefined; onStatusChange?: ((s: VoucherStatus) => void) | undefined; children?: ReactNode;
}) {
  const act = (s: VoucherStatus, msg: string) => { onStatusChange?.(s); toast.success(msg, { description: title }); onOpenChange(false); };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b border-border px-6 py-4 text-left">
          <div className="flex items-center gap-3"><SheetTitle className="num text-base">{title}</SheetTitle>{status && <StatusBadge status={status} />}</div>
          {subtitle && <SheetDescription>{subtitle}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            {fields.map(([k, v]) => (<div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>))}
          </dl>
          {lines && (
            <div>
              <p className="mb-2 text-sm font-semibold">Chi tiết hàng hóa</p>
              <div className="overflow-hidden rounded-md border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-3 py-2 text-left font-semibold">Hàng hóa</th><th className="px-3 py-2 text-right font-semibold">SL</th><th className="px-3 py-2 text-right font-semibold">Thành tiền</th></tr></thead>
                  <tbody>{lines.map((l) => { const p = productBySku(l.sku); return (
                    <tr key={l.sku} className="border-t border-border"><td className="px-3 py-2"><p className="font-medium">{p.name}</p><p className="num text-xs text-muted-foreground">{p.sku}</p></td><td className="num px-3 py-2 text-right">{fmtNum(l.qty)} <span className="text-muted-foreground">{p.unit}</span></td><td className="num px-3 py-2 text-right">{fmtVnd(l.qty * p.price)}</td></tr>
                  ); })}</tbody>
                </table>
              </div>
            </div>
          )}
          {children}
        </div>
        {onStatusChange && status && (
          <div className="flex justify-end gap-2 border-t border-border px-6 py-3">
            {status === "Nháp" && <><Button variant="outline" onClick={() => act("Đã hủy", "Đã hủy phiếu")}>Hủy phiếu</Button><Button onClick={() => act("Chờ duyệt", "Đã gửi duyệt")}>Gửi duyệt</Button></>}
            {status === "Chờ duyệt" && <><Button variant="outline" onClick={() => act("Nháp", "Đã trả phiếu về nháp")}>Từ chối</Button><Button onClick={() => act("Đã duyệt", "Đã duyệt phiếu")}>Duyệt phiếu</Button></>}
            {status === "Đã duyệt" && <Button onClick={() => act("Hoàn tất", "Đã ghi sổ kho, phiếu hoàn tất")}>Hoàn tất & ghi sổ</Button>}
            {status === "Đang vận chuyển" && <Button onClick={() => act("Hoàn tất", "Kho đến đã xác nhận nhận hàng")}>Xác nhận đã nhận</Button>}
            {status === "Đang kiểm" && <Button onClick={() => act("Chờ duyệt", "Đã chốt số liệu kiểm kê")}>Chốt số liệu</Button>}
            {(status === "Hoàn tất" || status === "Đã hủy") && <Button variant="outline" onClick={() => toast("Đang chuẩn bị bản in phiếu (mẫu)")}>In phiếu</Button>}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
