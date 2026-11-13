import { ClipboardCheck, ScanLine } from "lucide-react";
import { CommonTable, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

const handoverColumns: TableColumn<Record<string, unknown>>[] = [
  { key: "skuCode", title: "SKU" },
  { key: "productName", title: "Tên hàng" },
  { key: "expectedQuantity", title: "Dự kiến" },
  { key: "actualQuantity", title: "Thực tế" },
  { key: "differenceQuantity", title: "Chênh lệch" },
  { key: "handoverQuantity", title: "Đã bàn giao" },
];

export function HandoverEmptyState() {
  return (
    <Panel>
      <h2 className="border-b px-5 py-4 font-semibold">Biên bản kiểm kê & bàn giao</h2>
      <div className="space-y-4 border-b p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="empty-giver">Người giao</Label>
            <Input id="empty-giver" disabled placeholder="Theo phiên giao ca" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="empty-receiver">Người nhận</Label>
            <Input id="empty-receiver" disabled placeholder="Theo phiên giao ca" />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Chọn phiên để kiểm tra kết quả kiểm đếm, xác nhận hai bên và chính sách tồn bàn giao.
        </p>
        <Button disabled>
          <ClipboardCheck />
          Chốt tồn & giao ca
        </Button>
      </div>
      <CommonTable
        data={[]}
        columns={handoverColumns}
        minHeight={250}
        emptyText="Chưa chọn phiên để xác nhận tồn bàn giao."
      />
    </Panel>
  );
}
