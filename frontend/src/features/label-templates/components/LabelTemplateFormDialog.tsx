import { FormDialog } from "@/components/common";
import { labelTemplateFormConfig, toLabelTemplateInput } from "../label-template.form";
import { useSaveLabelTemplate } from "@/hooks/label-template.hooks";
import type { LabelTemplate } from "@/types/label-template.types";

/** Hộp thoại thêm mới (không truyền `template`) hoặc chỉnh sửa mẫu tem. */
export function LabelTemplateFormDialog({ open, onOpenChange, template, onSaved }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template?: LabelTemplate | null | undefined;
  onSaved: () => void;
}) {
  const save = useSaveLabelTemplate(template, () => { onOpenChange(false); onSaved(); });
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} width="2xl" saving={save.isPending}
      config={labelTemplateFormConfig(template)} onSubmit={(v) => save.mutate(toLabelTemplateInput(v))} />
  );
}
