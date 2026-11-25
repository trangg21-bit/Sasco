import { ClipboardCheck, ScanLine } from "lucide-react";
import { CommonTable, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

const scanColumns: TableColumn<Record<string, unknown>>[] = [
  { key: "epc", title: "EPC" },
  { key: "skuName", title: "Tên SKU" },
  { key: "warehouseName", title: "Kho" },
  { key: "areaName", title: "Quầy" },
  { key: "classification", title: "Kết quả" },
  { key: "readCount", title: "Lần đọc" },
  { key: "firstReadAt", title: "Đọc lần đầu" },
  { key: "lastReadAt", title: "Đọc gần nhất" },
];

export function ScanEmptyState() {
  return (
    <Panel>
      <div className="space-y-4 border-b p-5">
        <h2 className="font-semibold">Quét kiểm kê RFID</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="empty-device">Thiết bị / nguồn đọc</Label>
            <Input id="empty-device" disabled placeholder="Chọn phiên trước khi kết nối đầu đọc" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="empty-manual">Số đếm tay đối chứng (tùy chọn)</Label>
            <Input id="empty-manual" type="number" disabled />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="empty-epcs">EPC nhận được</Label>
          <Textarea
            id="empty-epcs"
            disabled
            rows={3}
            placeholder="EPC sẽ được ghi nhận trong lượt quét của phiên đã chọn"
          />
        </div>
        <Button disabled>
          <ScanLine />
          Bắt đầu quét
        </Button>
      </div>
      <CommonTable
        data={[]}
        columns={scanColumns}
        minHeight={250}
        emptyText="Chọn phiên giao ca để bắt đầu quét kiểm kê."
      />
    </Panel>
  );
}
