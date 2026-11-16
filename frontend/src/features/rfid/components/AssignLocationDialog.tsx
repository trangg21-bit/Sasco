import { ComboSelect, FormDialog } from "@/components/common";
import { useAssignLocation } from "@/hooks/rfid.hooks";
import type { MyWarehouse, RfidTag } from "@/types/rfid.types";

export function AssignLocationDialog({
  open,
  tags,
  onClose,
  warehouses,
  areas,
  onDone,
}: {
  open: boolean;
  tags?: RfidTag[] | null;
  onClose: () => void;
  warehouses: MyWarehouse[];
  areas: { id: string; warehouseId: string; code: string; name: string }[];
  onDone: () => void;
}) {
  const assign = useAssignLocation(() => {
    onClose();
    onDone();
  });

  if (!open && !tags) return null;

  const isSelectionMode = !!tags && tags.length > 0;
  const defaultWarehouseId = isSelectionMode ? tags[0]?.warehouseId : (warehouses[0]?.id ?? "");
  const defaultAreaId = isSelectionMode && tags.length === 1 ? (tags[0]?.areaId ?? undefined) : undefined;

  return (
    <FormDialog
      open={open || isSelectionMode}
      onOpenChange={(o) => !o && onClose()}
      width="lg"
      saving={assign.isPending}
      onSubmit={(v) => {
        const warehouseId = String(v["warehouseId"] ?? defaultWarehouseId);
        const areaId = String(v["areaId"]);
        const epcs = isSelectionMode
          ? tags.map((t) => t.epc)
          : String(v["epcs"] ?? "")
              .split(/[\s,;]+/)
              .filter(Boolean)
              .map((epc) => epc.toUpperCase());

        assign.mutate({ warehouseId, areaId, epcs });
      }}
      config={{
        defaultColumns: 12,
        title: "Phân khu RFID",
        description: isSelectionMode
          ? `Gán khu vực cho ${tags.length.toLocaleString("vi-VN")} RFID đã chọn.`
          : "Gán vị trí quầy kệ/khu vực cho EPC đang tồn. Thao tác không thay đổi số lượng tồn.",
        submitLabel: "Lưu phân khu",
        fields: [
          {
            key: "warehouseId",
            label: "Kho / cửa hàng",
            type: "select",
            required: true,
            defaultValue: defaultWarehouseId,
            disabled: isSelectionMode,
            options: warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })),
          },
          {
            key: "areaId",
            label: "Khu vực",
            type: "template",
            required: true,
            defaultValue: defaultAreaId,
            render: ({ value, set, values }) => {
              const currentWh = String(values["warehouseId"] ?? defaultWarehouseId);
              const availableAreas = areas.filter((ar) => ar.warehouseId === currentWh);
              const currentVal = typeof value === "string" ? value : (defaultAreaId ?? null);
              return (
                <ComboSelect
                  value={currentVal}
                  onChange={set}
                  placeholder={
                    availableAreas.length === 0
                      ? "Kho này chưa có khu vực nào"
                      : "Chọn khu vực / quầy kệ"
                  }
                  options={availableAreas.map((ar) => ({
                    value: ar.id,
                    label: `${ar.code} · ${ar.name}`,
                  }))}
                />
              );
            },
            validation: {
              custom: (value) => (!value ? "Vui lòng chọn khu vực" : null),
            },
          },
          ...(!isSelectionMode
            ? [
                {
                  key: "epcs",
                  label: "Danh sách EPC",
                  type: "textarea" as const,
                  required: true,
                  rows: 6,
                  description: "Mỗi EPC cách nhau bằng dòng hoặc dấu phẩy; tối đa 500 mã.",
                  validation: {
                    custom: (value: unknown) => {
                      const count = String(value ?? "")
                        .split(/[\s,;]+/)
                        .filter(Boolean).length;
                      if (count === 0) return "Cần nhập ít nhất 1 mã EPC.";
                      if (count > 500) return "Tối đa 500 EPC mỗi lần.";
                      return null;
                    },
                  },
                },
              ]
            : []),
        ],
      }}
    />
  );
}

