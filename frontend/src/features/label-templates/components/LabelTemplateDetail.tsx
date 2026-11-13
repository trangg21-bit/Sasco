import { ViewSidebar, type ViewAction, type ViewField, type ViewNavigation } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { LABEL_ELEMENT_LABEL } from "@/constants/label-template.constants";
import type { LabelTemplate } from "@/types/label-template.types";
import { LabelPreview } from "./LabelPreview";

/** Xem chi tiết mẫu tem: thông tin chung, bản xem trước và danh sách thành phần. */
export function LabelTemplateDetail({ template, onClose, actions, navigation }: {
  template: LabelTemplate | null;
  onClose: () => void;
  actions: ViewAction[];
  navigation?: ViewNavigation | undefined;
}) {
  if (!template) return null;
  const fields: ViewField[] = [
    { key: "code", label: "Mã mẫu" },
    { key: "name", label: "Tên mẫu" },
    { key: "size", label: "Kích thước", value: (d) => `${d["widthMm"]} × ${d["heightMm"]} mm` },
    { key: "rfidCount", label: "RFID đang dùng", type: "number" },
    { key: "active", label: "Trạng thái", type: "toggle", toggleLabels: ["Đang dùng", "Ngưng dùng"] },
    { key: "isDefault", label: "Mặc định", render: ({ value }) => (value ? <StatusBadge status="Mặc định" tone="brand" /> : <span className="text-muted-foreground">—</span>) },
    { key: "description", label: "Mô tả", layout: { columns: 12 } },
    { key: "preview", label: "Xem trước", type: "template", layout: { columns: 12 },
      render: () => <LabelPreview widthMm={template.widthMm} heightMm={template.heightMm} layout={template.layout} /> },
    { key: "elements", label: "Thành phần trên tem", type: "array", layout: { columns: 12 }, value: () => template.layout.elements,
      columns: [
        { key: "type", label: "Thành phần", render: ({ value }) => LABEL_ELEMENT_LABEL[value as keyof typeof LABEL_ELEMENT_LABEL] },
        { key: "x", label: "X (mm)", type: "number" },
        { key: "y", label: "Y (mm)", type: "number" },
        { key: "fontSize", label: "Cỡ chữ", type: "number" },
        { key: "visible", label: "Hiển thị", render: ({ value }) => (value ? "Có" : "Không") },
      ] },
    { key: "createdAt", label: "Tạo lúc", type: "datetime" },
    { key: "updatedAt", label: "Cập nhật lúc", type: "datetime" },
  ];
  return (
    <ViewSidebar open onOpenChange={(o) => !o && onClose()} width="xl" navigation={navigation}
      config={{ title: template.code, subtitle: template.name, data: { ...template }, fields, actions }} />
  );
}
