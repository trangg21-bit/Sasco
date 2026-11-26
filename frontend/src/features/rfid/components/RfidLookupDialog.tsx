import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { CommonTable, type TableColumn } from "@/components/common";
import { MODAL_WIDTH_CLASS } from "@/components/common/layout";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/admin-api";
import { MAX_LOOKUP, RFID_STATUS_MAP } from "@/constants/rfid.constants";
import { rfidService } from "@/services/rfid.service";
import { CarinaReader } from "@/components/app/CarinaReader";
import type { RfidTag } from "@/types/rfid.types";

const columns: TableColumn<RfidTag>[] = [
  { key: "epc", title: "Mã RFID", allowCopy: true, bold: true },
  { key: "skuCode", title: "SKU" },
  { key: "skuName", title: "Tên hàng", maxLength: 30 },
  { key: "unit", title: "ĐVT" },
  { key: "status", title: "Trạng thái", type: "status", statusMap: RFID_STATUS_MAP },
  { key: "warehouseName", title: "Kho hiện tại", render: (t) => t.warehouseName ?? "—" },
  { key: "labelTemplateName", title: "Mẫu tem", render: (t) => t.labelTemplateName ?? "—" },
];

/** Tra cứu thông tin sản phẩm qua mã RFID (nhập hoặc quét, mỗi mã một dòng). */
export function RfidLookupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [text, setText] = useState("");
  const lookup = useMutation({ mutationFn: rfidService.lookup, onError: (e) => toast.error(getErrorMessage(e)) });

  const epcs = [...new Set(text.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean))];
  const tooMany = epcs.length > MAX_LOOKUP;
  const canSearch = epcs.length > 0 && !tooMany && !lookup.isPending;
  const search = () => canSearch && lookup.mutate(epcs);
  const result = lookup.data;

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setText(""); lookup.reset(); } }}>
      <DialogContent className={cn("flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0", MODAL_WIDTH_CLASS)}>
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-base">Tra cứu RFID</DialogTitle>
          <DialogDescription>Nhập hoặc quét mã RFID (mỗi mã một dòng) để xem sản phẩm, trạng thái và vị trí.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {open && <CarinaReader onEpc={(epc) => setText((current) => [...new Set([...current.split(/[\s,;]+/).filter(Boolean), epc])].join("\n"))} />}
          <div className="space-y-1.5">
            <Label htmlFor="lookup-epc" className="text-xs font-medium text-muted-foreground">Mã RFID ({epcs.length}/{MAX_LOOKUP})</Label>
            <Textarea id="lookup-epc" rows={4} value={text} autoFocus placeholder="E2801160600002093F4A…" className="rounded-xl bg-card font-mono"
              onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) search(); }} />
            {tooMany && <p role="alert" className="text-xs text-destructive">Tra cứu tối đa {MAX_LOOKUP} mã mỗi lần.</p>}
          </div>
          {result && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-border">
                <CommonTable<RfidTag> rowKey="id" columns={columns} data={result.items} enablePaging={false} minHeight={0} minWidth={640} />
              </div>
              {result.notFound.length > 0 && (
                <div className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">
                  <p className="font-medium">Không tìm thấy {result.notFound.length} mã:</p>
                  <p className="break-all font-mono text-xs">{result.notFound.join(", ")}</p>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="shrink-0 items-center border-t border-border px-6 py-3">
          <Button type="button" disabled={!canSearch} onClick={search}>
            {lookup.isPending ? <Loader2 className="animate-spin" /> : <Search />}Tra cứu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
