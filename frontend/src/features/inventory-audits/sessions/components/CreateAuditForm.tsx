import { ComboSelect, FormDialog } from "@/components/common";
import type { AuditOptions, CreateAuditInput } from "@/types/inventory-audit.types";

export function CreateAuditForm({
  open,
  onOpenChange,
  options,
  warehouseId,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: AuditOptions;
  warehouseId: string | undefined;
  saving: boolean;
  onSave: (input: CreateAuditInput) => void;
}) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      saving={saving}
      width="lg"
      config={{
        defaultColumns: 6,
        title: "Tạo phiên giao ca",
        submitLabel: "Tạo phiên & chụp tồn",
        description:
          "Tự lấy bàn giao gần nhất của cùng khu vực. Phiên đầu tiên xác lập tồn đầu kỳ tại thời điểm tạo; các phiên sau lấy biến động từ lần chốt trước.",
        fields: [
          {
            key: "warehouseId",
            label: "Kho / cửa hàng",
            type: "select",
            required: true,
            placeholder: "Chọn kho / cửa hàng",
            defaultValue: warehouseId,
            disabled: !!warehouseId,
            options: options.warehouses.map((w) => ({
              value: w.id,
              label: `${w.code} · ${w.name}`,
            })),
          },
          {
            key: "areaId",
            label: "Khu vực",
            type: "template",
            render: ({ value, set, values }) => (
              <ComboSelect
                value={typeof value === "string" ? value : null}
                onChange={set}
                placeholder="Toàn kho / cửa hàng"
                options={options.areas
                  .filter((ar) => ar.warehouseId === values["warehouseId"])
                  .map((ar) => ({ value: ar.id, label: ar.name }))}
              />
            ),
            validation: {
              custom: (value, values) =>
                !value ||
                options.areas.some(
                  (ar) => ar.id === value && ar.warehouseId === values["warehouseId"],
                )
                  ? null
                  : "Chọn lại khu vực thuộc kho đã chọn.",
            },
          },
          {
            key: "shiftId",
            label: "Ca làm việc",
            type: "select",
            required: true,
            placeholder: "Chọn ca làm việc",
            options: options.shifts.map((s) => ({ value: s.id, label: s.name })),
          },
          {
            key: "receiverId",
            label: "Người nhận",
            type: "template",
            required: true,
            render: ({ value, set, values }) => (
              <ComboSelect
                value={typeof value === "string" ? value : null}
                onChange={set}
                placeholder="Chọn người nhận ca"
                options={options.users
                  .filter((u) => u.warehouseIds.includes(String(values["warehouseId"])))
                  .map((u) => ({ value: u.id, label: u.name }))}
              />
            ),
            validation: {
              custom: (value, values) =>
                options.users.some(
                  (u) => u.id === value && u.warehouseIds.includes(String(values["warehouseId"])),
                )
                  ? null
                  : "Người nhận phải được gán vào kho.",
            },
          },
          { key: "note", label: "Ghi chú", type: "textarea", placeholder: "Nhập ghi chú (nếu có)", layout: { columns: 12 }, validation: { maxLength: 1000 } },
        ],
      }}
      onSubmit={(values) =>
        onSave({
          warehouseId: String(values["warehouseId"]),
          areaId: values["areaId"] ? String(values["areaId"]) : null,
          shiftId: String(values["shiftId"]),
          receiverId: String(values["receiverId"]),
          note: String(values["note"] ?? ""),
        })
      }
    />
  );
}
