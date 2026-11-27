import { ClipboardCheck, ScanLine } from "lucide-react";
import { CommonTable, type TableColumn } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

const differenceColumns: TableColumn<Record<string, unknown>>[] = [
  { key: "epc", title: "EPC" },
  { key: "productName", title: "Tên hàng" },
  { key: "warehouseName", title: "Kho" },
  { key: "areaName", title: "Quầy" },
  { key: "kind", title: "Sai lệch" },
  { key: "status", title: "Xử lý" },
  { key: "lastSeenAt", title: "Lần đọc cuối" },
  { key: "reasonCode", title: "Nguyên nhân" },
];

export function DifferencesEmptyState() {
  return (
    <>
      <Panel>
        <h2 className="border-b px-5 py-4 font-semibold">Chênh lệch giữa tồn dự kiến và thực tế</h2>
        <CommonTable
          data={[]}
          columns={differenceColumns}
          minHeight={280}
          emptyText="Chọn phiên đã kiểm đếm để xem EPC chênh lệch và xử lý nguyên nhân."
        />
      </Panel>
      <Panel className="mt-4">
        <h3 className="border-b px-5 py-4 font-semibold">Đề nghị điều chỉnh tồn</h3>
        <CommonTable
          data={[]}
          minHeight={0}
          columns={[
            { key: "epc", title: "EPC" },
            { key: "warehouseName", title: "Kho" },
            { key: "areaName", title: "Quầy" },
            { key: "quantityChange", title: "Điều chỉnh" },
            { key: "reason", title: "Lý do" },
            { key: "status", title: "Trạng thái" },
          ]}
          emptyText="Chưa chọn phiên để tra cứu đề nghị điều chỉnh."
        />
      </Panel>
    </>
  );
}
