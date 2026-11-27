import type { Option } from "@/components/common";
import type { CategoryOption } from "@/types/category.types";

/**
 * Chuẩn hóa chuỗi tiếng Việt (bỏ dấu, chuyển chữ thường) để so sánh linh hoạt.
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/**
 * Lọc danh sách đơn vị tính tương thích theo nhóm hàng hóa được chọn.
 *
 * Quy tắc nghiệp vụ SASCO:
 * - Rượu / Đồ uống có cồn: Chỉ hiển thị đơn vị đóng chai (CHAI / Tính chai, Ly, Thùng, Bình...)
 * - Bánh kẹo & Socola: Hộp, Hũ, Gói, Túi, Thanh, Thùng...
 * - Đặc sản Việt Nam: Hộp, Hũ, Lon, Gói, Túi, Kg...
 * - Bia & Nước giải khát: Lon, Chai, Thùng, Két...
 *
 * Nếu chưa chọn nhóm hoặc nhóm chưa có cấu hình riêng (hoặc tập dữ liệu mock không có đơn vị khớp),
 * trả về toàn bộ đơn vị tính để đảm bảo không bị rỗng.
 */
export function getCompatibleUnitOptions(
  productGroupId: string | null | undefined,
  groups: CategoryOption[],
  units: CategoryOption[]
): Option[] {
  if (!productGroupId) {
    return units.map((u) => ({ value: u.id, label: u.name }));
  }

  const group = groups.find((g) => g.id === productGroupId);
  if (!group) {
    return units.map((u) => ({ value: u.id, label: u.name }));
  }

  // 1. ƯU TIÊN SỐ 1: Cấu hình map từ Backend (sasco.product_group_units)
  if (group.unitIds && group.unitIds.length > 0) {
    const mapped = units.filter((u) => group.unitIds!.includes(u.id));
    if (mapped.length > 0) {
      return mapped.map((u) => ({ value: u.id, label: u.name }));
    }
  }

  const groupCode = group.code.toUpperCase();
  const groupNorm = normalizeText(`${group.code} ${group.name} ${group.productTypeName ?? ""}`);

  let filtered = units;

  // 1. Nhóm Rượu (Mã CM hoặc tên có 'rượu', 'wine', 'whisky', 'vodka', 'liquor'...)
  if (groupCode === "CM" || groupNorm.includes("ruou") || groupNorm.includes("wine") || groupNorm.includes("liquor")) {
    filtered = units.filter((u) => {
      const code = u.code.toUpperCase();
      const name = normalizeText(u.name);
      return code === "CHAI" || name.includes("chai") || name.includes("ly") || name.includes("thung") || name.includes("binh");
    });
  }
  // 2. Nhóm Bánh Kẹo & Socola (Mã BK hoặc tên có 'bánh', 'kẹo', 'socola', 'chocolate')
  else if (groupCode === "BK" || groupNorm.includes("banh") || groupNorm.includes("keo") || groupNorm.includes("socola") || groupNorm.includes("chocolate")) {
    filtered = units.filter((u) => {
      const code = u.code.toUpperCase();
      const name = normalizeText(u.name);
      return code === "HOP" || code === "HU" || code === "GOI" || code === "TUI" ||
        name.includes("hop") || name.includes("hu") || name.includes("goi") || name.includes("tui") || name.includes("thanh");
    });
  }
  // 3. Nhóm Đặc Sản Việt Nam (Mã DS hoặc tên có 'đặc sản')
  else if (groupCode === "DS" || groupNorm.includes("dac san")) {
    filtered = units.filter((u) => {
      const code = u.code.toUpperCase();
      const name = normalizeText(u.name);
      return code === "LON" || code === "HOP" || code === "HU" || code === "GOI" || code === "TUI" ||
        name.includes("lon") || name.includes("hop") || name.includes("hu") || name.includes("goi") || name.includes("tui") || name.includes("kg");
    });
  }
  // 4. Bia, Nước giải khát / Nước ngọt
  else if (groupNorm.includes("bia") || groupNorm.includes("nuoc giai khat") || groupNorm.includes("nuoc ngot")) {
    filtered = units.filter((u) => {
      const code = u.code.toUpperCase();
      const name = normalizeText(u.name);
      return code === "LON" || code === "CHAI" || name.includes("lon") || name.includes("chai") || name.includes("ket") || name.includes("thung");
    });
  }

  // Nếu không có đơn vị nào khớp với bộ lọc đặc thù (vd trong môi trường test mock đơn giản), giữ nguyên toàn bộ units
  const result = filtered.length > 0 ? filtered : units;
  return result.map((u) => ({ value: u.id, label: u.name }));
}
