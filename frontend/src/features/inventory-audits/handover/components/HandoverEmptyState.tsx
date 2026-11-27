import { Printer } from "lucide-react";
import { CommonTable, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";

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
      <h2 className="border-b px-5 py-4 font-semibold">Báo cáo tồn & bàn giao ca</h2>
      <div className="space-y-4 border-b p-5">
        <p className="text-sm text-muted-foreground">
          Chọn phiên để xem hàng đủ, thiếu, thừa theo quầy và in biên bản để hai bên ký lưu.
        </p>
        <Button disabled>
          <Printer />
          In biên bản
        </Button>
      </div>
      <CommonTable
        data={[]}
        columns={handoverColumns}
        minHeight={250}
        emptyText="Chưa chọn phiên để xem báo cáo tồn bàn giao."
      />
    </Panel>
  );
}
