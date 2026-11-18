import { FormDialog } from "@/components/common";
import { GenerateRfidField } from "@/constants/rfid.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { useGenerateRfid } from "@/hooks/rfid.hooks";
import { skuOptionsLoader } from "@/hooks/sku.hooks";
import type { LabelTemplate } from "@/types/label-template.types";

const loadSkus = skuOptionsLoader(SkuOptionsRoute.Rfid);

const EPC_REGEX = /^[0-9A-Za-z]{1,64}$/;

/** Đăng ký EPC có sẵn cho một đơn vị hàng. */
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
      saving={generate.isPending}
      onSubmit={(v) => {
        const labelTemplateId = String(v[GenerateRfidField.LabelTemplate] ?? "");
        const epc = String(v[GenerateRfidField.Epc] ?? "").trim().toUpperCase();
        generate.mutate({
          skuId: String(v[GenerateRfidField.Sku]),
          epc,
          ...(labelTemplateId !== "" ? { labelTemplateId } : {}),
        });
      }}
      config={{
        title: "Tạo RFID",
        description: "Gán EPC có sẵn cho một đơn vị hàng. Mỗi EPC chỉ được dùng một lần.",
        submitLabel: "Tạo RFID",
        defaultColumns: 12,
        fields: [
          {
            key: GenerateRfidField.Sku,
            type: "select",
            label: "SKU",
            required: true,
            placeholder: "Tìm theo mã hoặc tên SKU",
            loadOptions: loadSkus,
            layout: { columns: 12 },
            validation: { errorMessage: "Chọn SKU" },
          },
          {
            key: GenerateRfidField.Epc,
            type: "text",
            label: "Mã RFID",
            required: true,
            placeholder: "Nhập mã RFID",
            layout: { columns: 12 },
            validation: {
              errorMessage: "Nhập mã RFID hợp lệ (chữ và số, tối đa 64 ký tự)",
              custom: (v) => {
                const s = String(v ?? "").trim();
                if (!s) return "Vui lòng nhập mã RFID";
                if (!EPC_REGEX.test(s)) return "Mã RFID chỉ gồm chữ và số, tối đa 64 ký tự";
                return null;
              },
            },
          },
          {
            key: GenerateRfidField.LabelTemplate,
            type: "select",
            label: "Mẫu tem",
            placeholder: "Mẫu mặc định",
            layout: { columns: 12 },
            options: templates.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` })),
          },
        ],
      }}
    />
  );
}
