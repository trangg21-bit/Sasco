import { useEffect } from "react";
import { CheckCircle2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ViewDialog, type ViewAction, type ViewField } from "@/components/common";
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
  { key: key("createdByName"), label: "Người tạo" },
  { key: key("createdAt"), label: "Tạo lúc", type: "datetime" },
  // Phiếu hoàn tất rồi bị hủy vẫn giữ thông tin lần nhập kho trước đó.
  { key: key("completedByName"), label: "Người hoàn tất", hidden: (d) => !d[key("completedAt")] },
  { key: key("completedAt"), label: "Nhập kho lúc", type: "datetime", hidden: (d) => !d[key("completedAt")] },
  { key: key("cancelledByName"), label: "Người hủy", hidden: (d) => d[key("status")] !== ReceiptStatus.Cancelled },
  { key: key("cancelledAt"), label: "Hủy lúc", type: "datetime", hidden: (d) => d[key("status")] !== ReceiptStatus.Cancelled },
  { key: key("discrepancyReason"), label: "Lý do chênh lệch", layout: { columns: 12 }, hidden: d => !d[key("discrepancyReason")] },
  { key: key("note"), label: "Ghi chú" },
  { key: key("cancelReason"), label: "Lý do hủy", layout: { columns: 12 }, hidden: (d) => d[key("status")] !== ReceiptStatus.Cancelled },
  { key: key("lines"), label: "Chi tiết sản phẩm", type: "array", layout: { columns: 12 },
    columns: [
      { key: lineKey("skuCode"), label: "SKU" },
      { key: lineKey("skuName"), label: "Tên hàng" },
      { key: lineKey("quantity"), label: "Dự kiến", type: "number" },
      { key: lineKey("receivedQuantity"), label: "Thực nhận", type: "number" },
      { key: lineKey("unitCost"), label: "Giá nhập", type: "money" },
      { key: lineKey("lineAmount"), label: "Thành tiền", type: "money" },
      { key: lineKey("lotNo"), label: "Số lô" },
      { key: lineKey("expiryDate"), label: "Hạn dùng", type: "date" },
    ] },
];

/** Xem chi tiết phiếu nhập (tải kèm các dòng). Phiếu Nháp có thêm nút sửa / nhận hàng / xóa; hủy phiếu và đưa hàng lên kệ chỉ thao tác từ menu dòng, không đặt trong chi tiết. */
export function ReceiptDetail({ receiptId, onClose, canWrite, onEdit, onComplete, onDelete }: {
  receiptId: string | null;
  onClose: () => void;
  canWrite: boolean;
  onEdit: (receipt: Receipt) => void;
  onComplete: (receipt: Receipt) => void;
  onDelete: (receipt: Receipt) => void;
}) {
  const detail = useReceiptDetail(receiptId);
  useEffect(() => { if (detail.error) toast.error(getErrorMessage(detail.error)); }, [detail.error]);
  const receipt = detail.data;
  if (receiptId === null || !receipt) return null;

  const isDraft = receipt.status === ReceiptStatus.Draft;
  const actions: ViewAction[] = canWrite && isDraft ? [
    { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "outline", onClick: () => onDelete(receipt) },
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, variant: "outline", onClick: () => onEdit(receipt) },
    { key: "complete", label: "Quét nhận hàng", icon: <CheckCircle2 />, onClick: () => onComplete(receipt) },
  ] : [];

  return (
    <ViewDialog open onOpenChange={(o) => !o && onClose()}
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
