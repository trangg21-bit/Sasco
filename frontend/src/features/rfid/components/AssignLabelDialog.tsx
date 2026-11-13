import { FormDialog } from "@/components/common";
import type { LabelTemplate } from "@/types/label-template.types";
import { useAssignLabelTemplate } from "@/hooks/rfid.hooks";
import type { RfidTag } from "@/types/rfid.types";

/** Cấu hình tem cho từng RFID: gán (hoặc bỏ) mẫu tem cho các RFID đã chọn. RFID đã ngưng sử dụng được bỏ qua. */
export function AssignLabelDialog({ tags, onClose, templates, onDone }: {
  tags: RfidTag[] | null;
  onClose: () => void;
  templates: LabelTemplate[];
  onDone: () => void;
}) {
  const assign = useAssignLabelTemplate(() => { onClose(); onDone(); });
  if (!tags) return null;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      width="md"
      saving={assign.isPending}
      onSubmit={(v) => assign.mutate({ rfidIds: tags.map((t) => t.id), labelTemplateId: String(v["labelTemplateId"] ?? "") || null })}
      config={{
        title: "Gán mẫu tem",
        description: `Áp dụng cho ${tags.length.toLocaleString("vi-VN")} RFID đã chọn. Để trống để bỏ mẫu tem.`,
        submitLabel: "Áp dụng",
        defaultColumns: 12,
        fields: [
          { key: "labelTemplateId", type: "select", label: "Mẫu tem", placeholder: "Không dùng mẫu tem",
            defaultValue: tags.length === 1 ? (tags[0]?.labelTemplateId ?? "") : "",
            options: templates.map((t) => ({ value: t.id, label: `${t.code} · ${t.name} (${t.widthMm} × ${t.heightMm} mm)` })) },
        ],
      }}
    />
  );
}
