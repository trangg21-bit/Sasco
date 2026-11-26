import { FormDialog } from "@/components/common";
import { RFID_STATUS_LABEL, RFID_STATUS_OPTIONS } from "@/constants/rfid.constants";
import { useChangeRfidStatus } from "@/hooks/rfid.hooks";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";

/** Đổi trạng thái RFID. Cho phép chuyển sang bất kỳ trạng thái nào trong danh mục. */
export function ChangeStatusDialog({ tag, onClose, warehouses, onDone }: {
  tag: RfidTag | null;
  onClose: () => void;
  warehouses: AssignedWarehouse[];
  onDone: () => void;
}) {
  const change = useChangeRfidStatus(() => { onClose(); onDone(); });
  if (!tag) return null;

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      saving={change.isPending}
      onSubmit={(v) => {
        const status = v["status"] as RfidStatus;
        change.mutate({
          id: tag.id,
          status,
          ...(status === RfidStatus.InStock || status === RfidStatus.OnShelf ? { warehouseId: String(v["warehouseId"]) } : {}),
          ...(status === RfidStatus.Void ? { reason: String(v["reason"]) } : {}),
        });
      }}
      config={{
        title: "Đổi trạng thái RFID",
        description: `${tag.epc} · hiện tại: ${RFID_STATUS_LABEL[tag.status]}`,
        submitLabel: "Cập nhật trạng thái",
        defaultColumns: 12,
        data: {
          status: tag.status,
          warehouseId: tag.warehouseId || (warehouses[0]?.id ?? ""),
          reason: tag.voidReason ?? "",
        },
        fields: [
          {
            key: "status",
            type: "select",
            label: "Trạng thái mới",
            required: true,
            placeholder: "Chọn trạng thái",
            options: RFID_STATUS_OPTIONS,
            validation: {
              errorMessage: "Chọn trạng thái mới",
            },
          },
          {
            key: "warehouseId",
            type: "select",
            label: "Kho nhận",
            required: (v) => v["status"] === RfidStatus.InStock || v["status"] === RfidStatus.OnShelf,
            placeholder: "Chọn kho",
            options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })),
            hidden: (v) => v["status"] !== RfidStatus.InStock && v["status"] !== RfidStatus.OnShelf,
            validation: { errorMessage: "Chọn kho" },
          },
          {
            key: "reason",
            type: "textarea",
            label: "Lý do ngưng sử dụng",
            required: (v) => v["status"] === RfidStatus.Void,
            rows: 3,
            hidden: (v) => v["status"] !== RfidStatus.Void,
            validation: { maxLength: 500, errorMessage: "Nhập lý do" },
          },
        ],
      }}
    />
  );
}
