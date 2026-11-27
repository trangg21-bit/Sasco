import { ComboSelect, FormDialog, toISODate } from "@/components/common";
import { useAuth } from "@/components/app/AuthProvider";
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
  const auth = useAuth();
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      saving={saving}
      config={{
        defaultColumns: 6,
        title: "Tạo phiên giao ca",
        submitLabel: "Tạo phiên",
        description:
          "Lên lịch trước cho một ngày hoặc nhiều ngày liên tiếp (tối đa 31 ngày), cùng ca và phân công. Tồn đầu ca được xác lập khi bắt đầu ca; tồn cuối ca được chụp khi bắt đầu kiểm kê.",
        fields: [
          {
            key: "businessDate",
            label: "Từ ngày",
            type: "date",
            required: true,
            defaultValue: toISODate(new Date()),
            validation: {
              custom: (value, values) => {
                if (!value) return "Vui lòng chọn ngày bắt đầu.";
                const end = values["endDate"] ? String(values["endDate"]) : null;
                if (end && String(value) > end) {
                  return "Từ ngày phải nhỏ hơn hoặc bằng Đến ngày.";
                }
                return null;
              },
            },
          },
          {
            key: "endDate",
            label: "Đến ngày",
            type: "date",
            required: true,
            defaultValue: toISODate(new Date()),
            validation: {
              custom: (value, values) => {
                if (!value) return "Vui lòng chọn ngày kết thúc.";
                const start = values["businessDate"] ? String(values["businessDate"]) : null;
                const end = String(value);
                if (start && end < start) {
                  return "Đến ngày phải lớn hơn hoặc bằng Từ ngày.";
                }
                if (start && Date.parse(end) - Date.parse(start) > 30 * 86400000) {
                  return "Khoảng thời gian tối đa là 31 ngày liên tiếp.";
                }
                return null;
              },
            },
          },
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
            render: ({ value, set, values }) => {
              const selectedWh = values["warehouseId"] ? String(values["warehouseId"]) : undefined;
              const filtered = selectedWh
                ? options.areas.filter((ar) => ar.warehouseId === selectedWh)
                : options.areas;
              return (
                <ComboSelect
                  value={typeof value === "string" ? value : null}
                  onChange={set}
                  placeholder="Toàn kho / cửa hàng"
                  options={filtered.map((ar) => ({ value: ar.id, label: ar.name }))}
                />
              );
            },
            validation: {
              custom: (value, values) =>
                !value ||
                  options.areas.some(
                    (ar) =>
                      ar.id === value &&
                      (!values["warehouseId"] || ar.warehouseId === values["warehouseId"]),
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
            key: "giverId",
            label: "Người giao / Phụ trách ca",
            type: "template",
            required: true,
            render: ({ value, set, values }) => {
              const selectedWh = values["warehouseId"] ? String(values["warehouseId"]) : undefined;
              const filteredUsers = selectedWh
                ? options.users.filter((u) => u.warehouseIds.includes(selectedWh))
                : options.users;
              const selectedUser =
                options.users.find((u) => u.id === value) ??
                (auth.user?.id === value ? auth.user : null);
              const userOptions = filteredUsers.map((u) => ({ value: u.id, label: u.name }));
              if (selectedUser && !userOptions.some((o) => o.value === selectedUser.id)) {
                userOptions.unshift({ value: selectedUser.id, label: selectedUser.name });
              }
              return (
                <ComboSelect
                  value={typeof value === "string" ? value : null}
                  onChange={set}
                  placeholder="Chọn người phụ trách ca"
                  options={userOptions}
                />
              );
            },
            validation: {
              custom: (value, values) => {
                if (!value) return "Vui lòng chọn người phụ trách ca.";
                const wh = values["warehouseId"] ? String(values["warehouseId"]) : "";
                if (!wh) return null;
                return options.users.some((u) => u.id === value && u.warehouseIds.includes(wh))
                  ? null
                  : "Người giao phải được gán vào kho đã chọn.";
              },
            },
          },
          {
            key: "receiverId",
            label: "Người nhận",
            type: "template",
            required: true,
            render: ({ value, set, values }) => {
              const selectedWh = values["warehouseId"] ? String(values["warehouseId"]) : undefined;
              const filteredUsers = selectedWh
                ? options.users.filter((u) => u.warehouseIds.includes(selectedWh))
                : options.users;
              const selectedUser = options.users.find((u) => u.id === value);
              const userOptions = filteredUsers.map((u) => ({ value: u.id, label: u.name }));
              if (selectedUser && !userOptions.some((o) => o.value === selectedUser.id)) {
                userOptions.unshift({ value: selectedUser.id, label: selectedUser.name });
              }
              return (
                <ComboSelect
                  value={typeof value === "string" ? value : null}
                  onChange={set}
                  placeholder="Chọn người nhận ca"
                  options={userOptions}
                />
              );
            },
            validation: {
              custom: (value, values) => {
                if (!value) return "Vui lòng chọn người nhận ca.";
                const wh = values["warehouseId"] ? String(values["warehouseId"]) : "";
                if (!wh) return null;
                return options.users.some((u) => u.id === value && u.warehouseIds.includes(wh))
                  ? null
                  : "Người nhận phải được gán vào kho đã chọn.";
              },
            },
          },
          {
            key: "note",
            label: "Ghi chú",
            type: "textarea",
            placeholder: "Nhập ghi chú (nếu có)",
            layout: { columns: 12 },
            validation: { maxLength: 1000 },
          },
        ],
      }}
      onSubmit={(values) =>
        onSave({
          businessDate: String(values["businessDate"]),
          endDate: String(values["endDate"] ?? values["businessDate"]),
          giverId: String(values["giverId"]),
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
