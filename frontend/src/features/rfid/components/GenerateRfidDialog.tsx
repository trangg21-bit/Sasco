import { FormDialog } from "@/components/common";
import type { LabelTemplate } from "@/types/label-template.types";
import { MAX_GENERATE, UUID_PATTERN } from "@/constants/rfid.constants";
import { useGenerateRfid } from "@/hooks/rfid.hooks";

/** Tạo mới RFID: sinh hàng loạt mã EPC cho một SKU. */
export function GenerateRfidDialog({ open, onOpenChange, templates, onDone }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: LabelTemplate[];
  onDone: () => void;
}) {
  const generate = useGenerateRfid(() => { onOpenChange(false); onDone(); });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      width="md"
      saving={generate.isPending}
      onSubmit={(v) => {
        const labelTemplateId = String(v["labelTemplateId"] ?? "");
        generate.mutate({ skuId: String(v["skuId"]), quantity: Number(v["quantity"]), ...(labelTemplateId ? { labelTemplateId } : {}) });
      }}
      config={{
        title: "Tạo RFID",
        description: "Hệ thống tự sinh mã RFID không trùng cho SKU được chọn.",
        submitLabel: "Tạo RFID",
        defaultColumns: 12,
        fields: [
          { key: "skuId", type: "text", label: "SKU", required: true, placeholder: "Mã định danh (ID) của SKU",
            description: "Chọn theo tên hàng sẽ có khi danh mục SKU hoàn thiện.",
            validation: { pattern: UUID_PATTERN, errorMessage: "Mã SKU không hợp lệ" } },
          { key: "quantity", type: "number", label: "Số lượng RFID", required: true, placeholder: "VD: 100", layout: { columns: 6 },
            validation: { min: 1, max: MAX_GENERATE, errorMessage: `Số lượng từ 1 đến ${MAX_GENERATE}` } },
          { key: "labelTemplateId", type: "select", label: "Mẫu tem", placeholder: "Mẫu mặc định", layout: { columns: 6 },
            options: templates.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` })) },
        ],
      }}
    />
  );
}
