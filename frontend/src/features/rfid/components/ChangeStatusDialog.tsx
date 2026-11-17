import { FormDialog } from "@/components/common";
import { RFID_STATUS_LABEL, RFID_STATUS_OPTIONS } from "@/constants/rfid.constants";
import { useChangeRfidStatus } from "@/hooks/rfid.hooks";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";
import type { AssignedWarehouse } from "@/types/warehouse.types";

/** Đổi trạng thái RFID. Giá trị mặc định là trạng thái hiện tại, danh sách chọn không hiện trạng thái hiện tại. */
export function ChangeStatusDialog({ tag, onClose, warehouses, onDone }: {
  tag: RfidTag | null;
  onClose: () => void;
  warehouses: AssignedWarehouse[];
  onDone: () => void;
}) {
  const change = useChangeRfidStatus(() => { onClose(); onDone(); });
  if (!tag) return null;

  const statusOptions = RFID_STATUS_OPTIONS.map((o) => ({
    ...o,
    hidden: o.value === tag.status,
  }));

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
          ...(status === RfidStatus.InStock ? { warehouseId: String(v["warehouseId"]) } : {}),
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
        },
        fields: [
          {
            key: "status",
            type: "select",
            label: "Trạng thái mới",
            required: true,
            placeholder: "Chọn trạng thái",
            options: statusOptions,
            validation: {
              errorMessage: "Chọn trạng thái mới",
              custom: (v) => (v === tag.status ? "Vui lòng chọn trạng thái mới khác trạng thái hiện tại" : null),
            },
          },
          {
            key: "warehouseId",
            type: "select",
            label: "Kho nhận",
            required: true,
            placeholder: "Chọn kho",
            options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })),
            hidden: (v) => v["status"] !== RfidStatus.InStock,
            validation: { errorMessage: "Chọn kho" },
          },
          {
            key: "reason",
            type: "textarea",
            label: "Lý do ngưng sử dụng",
            required: true,
            rows: 3,
            hidden: (v) => v["status"] !== RfidStatus.Void,
            validation: { maxLength: 500, errorMessage: "Nhập lý do" },
          },
        ],
      }}
    />
  );
}
