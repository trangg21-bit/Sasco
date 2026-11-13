import { useEffect } from "react";
import { CheckCircle2, Pencil, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { ViewSidebar, type ViewAction, type ViewField, type ViewNavigation } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { RECEIPT_STATUS_LABEL, RECEIPT_STATUS_MAP, RECEIPT_STATUS_TONE } from "@/constants/receipt.constants";
import { useReceiptDetail } from "@/hooks/receipt.hooks";
import { getErrorMessage } from "@/lib/admin-api";
import { keyOf } from "@/lib/typed-key";
import { ReceiptStatus, type Receipt, type ReceiptLine } from "@/types/receipt.types";

const key = keyOf<Receipt>();
const lineKey = keyOf<ReceiptLine>();

const fields: ViewField[] = [
  { key: key("status"), label: "Trạng thái", type: "status", statusMap: RECEIPT_STATUS_MAP },
  { key: key("warehouseName"), label: "Kho nhận" },
  { key: key("supplierName"), label: "Nhà cung cấp" },
  { key: key("receiptDate"), label: "Ngày chứng từ", type: "date" },
  { key: key("invoiceNo"), label: "Số hóa đơn / tờ khai" },
  { key: key("totalQuantity"), label: "Tổng số lượng", type: "number" },
  { key: key("totalAmount"), label: "Giá trị", type: "money" },
  { key: key("note"), label: "Ghi chú", layout: { columns: 12 } },
  { key: key("cancelReason"), label: "Lý do hủy", layout: { columns: 12 }, hidden: (d) => d[key("status")] !== ReceiptStatus.Cancelled },
  { key: key("completedAt"), label: "Nhập kho lúc", type: "datetime", hidden: (d) => d[key("status")] !== ReceiptStatus.Completed },
  { key: key("completedByName"), label: "Người hoàn tất", hidden: (d) => d[key("status")] !== ReceiptStatus.Completed },
  { key: key("createdByName"), label: "Người tạo" },
  { key: key("createdAt"), label: "Tạo lúc", type: "datetime" },
  { key: key("lines"), label: "Chi tiết sản phẩm", type: "array", layout: { columns: 12 },
    columns: [
      { key: lineKey("skuCode"), label: "SKU" },
      { key: lineKey("skuName"), label: "Tên hàng" },
      { key: lineKey("quantity"), label: "Số lượng", type: "number" },
      { key: lineKey("unitCost"), label: "Giá nhập", type: "money" },
      { key: lineKey("lineAmount"), label: "Thành tiền", type: "money" },
      { key: lineKey("lotNo"), label: "Số lô" },
      { key: lineKey("expiryDate"), label: "Hạn dùng", type: "date" },
    ] },
];

/** Xem chi tiết phiếu nhập (tải kèm các dòng). Phiếu Nháp có thêm nút sửa / hoàn tất / hủy / xóa. */
export function ReceiptDetail({ receiptId, onClose, navigation, canWrite, onEdit, onComplete, onCancel, onDelete }: {
  receiptId: string | null;
  onClose: () => void;
  navigation?: ViewNavigation | undefined;
  canWrite: boolean;
  onEdit: (receipt: Receipt) => void;
  onComplete: (receipt: Receipt) => void;
  onCancel: (receipt: Receipt) => void;
  onDelete: (receipt: Receipt) => void;
}) {
  const detail = useReceiptDetail(receiptId);
  useEffect(() => { if (detail.error) toast.error(getErrorMessage(detail.error)); }, [detail.error]);
  const receipt = detail.data;
  if (receiptId === null || !receipt) return null;

  const isDraft = receipt.status === ReceiptStatus.Draft;
  const actions: ViewAction[] = canWrite && isDraft ? [
    { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "outline", onClick: () => onDelete(receipt) },
    { key: "cancel", label: "Hủy phiếu", icon: <XCircle />, variant: "outline", onClick: () => onCancel(receipt) },
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, variant: "outline", onClick: () => onEdit(receipt) },
    { key: "complete", label: "Hoàn tất", icon: <CheckCircle2 />, onClick: () => onComplete(receipt) },
  ] : [];

  return (
    <ViewSidebar open onOpenChange={(o) => !o && onClose()} width="xl" navigation={navigation}
      config={{
        title: receipt.code,
        subtitle: "Chi tiết phiếu nhập",
        badge: <StatusBadge status={RECEIPT_STATUS_LABEL[receipt.status]} tone={RECEIPT_STATUS_TONE[receipt.status]} />,
        data: { ...receipt },
        fields,
        actions,
      }} />
  );
}
