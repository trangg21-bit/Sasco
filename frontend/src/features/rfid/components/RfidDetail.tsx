import { ViewSidebar, type ViewAction, type ViewField, type ViewNavigation } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { RFID_STATUS_LABEL, RFID_STATUS_MAP, RFID_STATUS_TONE } from "@/constants/rfid.constants";
import type { RfidTag } from "@/types/rfid.types";

const fields: ViewField[] = [
  { key: "epc", label: "Mã RFID (EPC)", layout: { columns: 12 } },
  { key: "status", label: "Trạng thái", type: "status", statusMap: RFID_STATUS_MAP },
  { key: "skuCode", label: "SKU" },
  { key: "skuName", label: "Tên hàng" },
  { key: "productName", label: "Sản phẩm" },
  { key: "unit", label: "Đơn vị tính" },
  { key: "warehouseName", label: "Kho hiện tại" },
  { key: "labelTemplateName", label: "Mẫu tem" },
  { key: "stockedAt", label: "Vào kho lúc", type: "datetime" },
  { key: "receiptLineId", label: "Dòng phiếu nhập" },
  { key: "voidReason", label: "Lý do ngưng sử dụng", layout: { columns: 12 }, hidden: (d) => !d["voidReason"] },
  { key: "createdAt", label: "Tạo lúc", type: "datetime" },
  { key: "updatedAt", label: "Cập nhật lúc", type: "datetime" },
];

/** Xem chi tiết một RFID, kèm nút hành động và chuyển qua lại giữa các dòng của trang. */
export function RfidDetail({ tag, onClose, actions, navigation }: {
  tag: RfidTag | null;
  onClose: () => void;
  actions: ViewAction[];
  navigation?: ViewNavigation | undefined;
}) {
  if (!tag) return null;
  return (
    <ViewSidebar open onOpenChange={(o) => !o && onClose()} navigation={navigation}
      config={{
        title: tag.epc,
        subtitle: "Thông tin RFID",
        badge: <StatusBadge status={RFID_STATUS_LABEL[tag.status]} tone={RFID_STATUS_TONE[tag.status]} />,
        data: { ...tag },
        fields,
        actions,
      }} />
  );
}
