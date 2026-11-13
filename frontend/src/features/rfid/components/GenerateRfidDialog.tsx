import { FormDialog } from "@/components/common";
import { GenerateRfidField, MAX_GENERATE } from "@/constants/rfid.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { useGenerateRfid } from "@/hooks/rfid.hooks";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import type { LabelTemplate } from "@/types/label-template.types";

const loadSkus = skuOptionsLoader(SkuOptionsRoute.Rfid);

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
        const labelTemplateId = String(v[GenerateRfidField.LabelTemplate]);
        generate.mutate({
          skuId: String(v[GenerateRfidField.Sku]),
          quantity: Number(v[GenerateRfidField.Quantity]),
          ...(labelTemplateId !== "" ? { labelTemplateId } : {}),
        });
      }}
      config={{
        title: "Tạo RFID",
        description: "Hệ thống tự sinh mã RFID không trùng cho SKU được chọn.",
        submitLabel: "Tạo RFID",
        defaultColumns: 12,
        fields: [
          { key: GenerateRfidField.Sku, type: "select", label: "SKU", required: true, placeholder: "Tìm theo mã hoặc tên SKU", loadOptions: loadSkus,
            validation: { errorMessage: "Chọn SKU" } },
          { key: GenerateRfidField.Quantity, type: "number", label: "Số lượng RFID", required: true, placeholder: "VD: 100", layout: { columns: 6 },
            validation: { min: 1, max: MAX_GENERATE, errorMessage: `Số lượng từ 1 đến ${MAX_GENERATE}` } },
          { key: GenerateRfidField.LabelTemplate, type: "select", label: "Mẫu tem", placeholder: "Mẫu mặc định", layout: { columns: 6 },
            options: templates.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` })) },
        ],
      }}
    />
  );
}
