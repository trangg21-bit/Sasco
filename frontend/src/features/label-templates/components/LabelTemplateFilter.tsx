import { FilterBar, type FilterField, type FilterValues } from "@/components/common";

const filters: FilterField[] = [
  { key: "q", label: "Tìm kiếm", type: "text", placeholder: "Mã hoặc tên mẫu tem" },
  { key: "active", label: "Trạng thái", type: "select", options: [{ value: "true", label: "Đang dùng" }, { value: "false", label: "Ngưng dùng" }] },
];

export function LabelTemplateFilter({ onSearch }: { onSearch: (values: FilterValues) => void }) {
  return <FilterBar filters={filters} onSearch={onSearch} />;
}
