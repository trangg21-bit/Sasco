import { CheckCircle2, PauseCircle, Pencil, Trash2 } from "lucide-react";
import { ViewSidebar, type ViewAction, type ViewField, type ViewNavigation } from "@/components/common";
import { StatusBadge } from "@/components/app/StatusBadge";
import { activeLabel } from "@/constants/status.constants";
import { keyOf } from "@/lib/typed-key";
import { CategoryKind, type Category } from "@/types/category.types";

const key = keyOf<Category>();

function fieldsOf(kind: CategoryKind): ViewField[] {
  return [
    { key: key("code"), label: "Mã" },
    { key: key("name"), label: "Tên" },
    ...(kind === CategoryKind.ProductGroups ? [{ key: key("productTypeName"), label: "Loại hàng hóa" }] : []),
    ...(kind === CategoryKind.Units ? [{ key: key("symbol"), label: "Ký hiệu" }] : []),
    ...(kind !== CategoryKind.Units ? [{ key: key("sortOrder"), label: "Thứ tự hiển thị", type: "number" as const }] : []),
    { key: key("active"), label: "Trạng thái", type: "toggle", toggleLabels: [activeLabel(true), activeLabel(false)] },
    { key: key("usageCount"), label: kind === CategoryKind.ProductTypes ? "Sản phẩm và nhóm đang dùng" : "Sản phẩm đang dùng", type: "number" },
    { key: key("description"), label: "Mô tả", layout: { columns: 12 } },
    { key: key("createdAt"), label: "Tạo lúc", type: "datetime" },
    { key: key("updatedAt"), label: "Cập nhật lúc", type: "datetime" },
  ];
}

/** Xem chi tiết một mục danh mục, kèm nút sửa / ngưng dùng / xóa. */
export function CategoryDetail({ kind, category, onClose, navigation, canWrite, onEdit, onToggleActive, onDelete }: {
  kind: CategoryKind;
  category: Category | null;
  onClose: () => void;
  navigation?: ViewNavigation | undefined;
  canWrite: boolean;
  onEdit: (category: Category) => void;
  onToggleActive: (category: Category) => void;
  onDelete: (category: Category) => void;
}) {
  if (!category) return null;
  const actions: ViewAction[] = canWrite ? [
    { key: "delete", label: "Xóa", icon: <Trash2 />, variant: "outline", onClick: () => onDelete(category) },
    { key: "toggle", label: category.active ? "Ngưng dùng" : "Kích hoạt", icon: category.active ? <PauseCircle /> : <CheckCircle2 />, variant: "outline", onClick: () => onToggleActive(category) },
    { key: "edit", label: "Chỉnh sửa", icon: <Pencil />, onClick: () => onEdit(category) },
  ] : [];
  return (
    <ViewSidebar open onOpenChange={(o) => !o && onClose()} navigation={navigation}
      config={{
        title: category.code,
        subtitle: category.name,
        badge: <StatusBadge status={activeLabel(category.active)} tone={category.active ? "success" : "neutral"} />,
        data: { ...category },
        fields: fieldsOf(kind),
        actions,
      }} />
  );
}
