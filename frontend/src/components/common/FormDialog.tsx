import { useRef, type ReactNode } from "react";
import { Loader2, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { MODAL_WIDTH_CLASS } from "./layout";
import { FieldGrid, TabsBlock, useFormEngine, type FormConfig, type FormValues } from "./FormSidebar";

export type FormDialogAction = {
  /** Khóa gửi lại ở `onSubmit(values, key)` để biết người dùng bấm nút nào */
  key: string;
  label: string;
  /** Mặc định: nút cuối là chính (default), các nút còn lại là outline */
  variant?: ButtonProps["variant"];
  /** Biểu tượng đầu nút (mặc định: Lưu) */
  icon?: ReactNode;
};

export type FormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Cùng cấu hình với FormSidebar. `defaultColumns` mặc định 4 (lưới 3 cột) */
  config: FormConfig;
  saving?: boolean;
  /** Các nút ở chân hộp thoại, đứng sau nút "Hủy". Mặc định: một nút "Lưu" / "Cập nhật" */
  actions?: FormDialogAction[];
  /** Nhận giá trị đã kiểm tra hợp lệ + khóa nút được bấm */
  onSubmit: (values: FormValues, actionKey: string) => void;
  onCancel?: () => void;
  /** Thông báo toast khi form còn lỗi. `false` để tắt. Mặc định: "Vui lòng kiểm tra các trường bắt buộc" */
  invalidMessage?: string | false;
  className?: string;
};

/**
 * Hộp thoại thêm mới / chỉnh sửa dùng chung. Chỉ cần truyền `config` (field, bố cục, kiểm tra) và `onSubmit`:
 * tiêu đề + mô tả, lưới 3 cột, bảng chi tiết (array variant "table"), chân nút Hủy / Lưu nháp / Gửi duyệt…
 *
 * ```tsx
 * <FormDialog open={open} onOpenChange={setOpen}
 *   config={{ title: "Tạo phiếu nhập kho", description: "…", fields: [...] }}
 *   actions={[{ key: "draft", label: "Lưu nháp" }, { key: "submit", label: "Gửi duyệt" }]}
 *   onSubmit={(values, action) => save(values, action)} />
 * ```
 */
export function FormDialog({ open, onOpenChange, config, saving = false, actions, onSubmit, onCancel, invalidMessage, className }: FormDialogProps) {
  const { values, errors, setValue, submit, formRef, idPrefix } = useFormEngine(config, open);
  const cols = config.defaultColumns ?? 4;
  const list: FormDialogAction[] = actions?.length ? actions : [{ key: "save", label: config.submitLabel ?? (config.isEdit ? "Cập nhật" : "Lưu") }];
  const last = list[list.length - 1]!;
  const pending = useRef(last.key);

  const run = (key: string) => {
    if (saving) return;
    pending.current = key;
    const out = submit();
    if (!out) { if (invalidMessage !== false) toast.error(invalidMessage ?? "Vui lòng kiểm tra các trường bắt buộc"); return; }
    onSubmit(out, key);
  };
  const close = () => { onCancel?.(); onOpenChange(false); };
  const handleOpenChange = (o: boolean) => { if (saving && !o) return; if (!o) onCancel?.(); onOpenChange(o); };
  const title = config.isEdit && config.editTitle ? config.editTitle : config.title;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={cn("flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0", MODAL_WIDTH_CLASS, className)}>
        <form ref={formRef} noValidate onSubmit={(e) => { e.preventDefault(); run(last.key); }} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
            <DialogTitle className="text-base">{title}</DialogTitle>
            <DialogDescription className={config.description ? "" : "sr-only"}>{config.description ?? "Nhập thông tin rồi bấm lưu"}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {config.tabs && config.tabs.length > 0 && <TabsBlock tabs={config.tabs} values={values} errors={errors} setValue={setValue} idPrefix={idPrefix} defaultColumns={cols} />}
            {config.fields.length > 0 && <FieldGrid fields={config.fields} values={values} errors={errors} setValue={setValue} idPrefix={idPrefix} defaultColumns={cols} />}
            {config.afterFields}
          </div>
          <DialogFooter className="shrink-0 items-center border-t border-border px-6 py-3">
            {config.extraFooter && <div className="mr-auto">{config.extraFooter}</div>}
            <Button type="button" variant="outline" onClick={close} disabled={saving}><X />{config.cancelLabel ?? "Hủy"}</Button>
            {list.map((a, i) => {
              const isLast = i === list.length - 1;
              return (
                <Button key={a.key} type={isLast ? "submit" : "button"} variant={a.variant ?? (isLast ? "default" : "outline")} disabled={saving} onClick={isLast ? undefined : () => run(a.key)}>
                  {saving && pending.current === a.key ? <Loader2 className="animate-spin" /> : (a.icon ?? <Save />)}
                  {a.label}
                </Button>
              );
            })}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
