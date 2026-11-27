import { describe, expect, it } from "vitest";
import { getCompatibleUnitOptions } from "@/lib/group-unit-filter";
import type { CategoryOption } from "@/types/category.types";

const mockGroups: CategoryOption[] = [
  { id: "g-wine", code: "CM", name: "Rượu", productTypeId: "t1", productTypeName: "Đồ uống" },
  { id: "g-candy", code: "BK", name: "Bánh Kẹo & Socola", productTypeId: "t2", productTypeName: "Thực phẩm" },
  { id: "g-specialty", code: "DS", name: "Đặc Sản Việt Nam", productTypeId: "t2", productTypeName: "Thực phẩm" },
  { id: "g-drink", code: "BEV", name: "Bia & Nước giải khát", productTypeId: "t1", productTypeName: "Đồ uống" },
  { id: "g-other", code: "OTHER", name: "Mặt hàng khác", productTypeId: "t3", productTypeName: "Khác" },
];

const mockUnits: CategoryOption[] = [
  { id: "u-bottle", code: "CHAI", name: "Tính chai" },
  { id: "u-box", code: "HOP", name: "Hộp" },
  { id: "u-jar", code: "HU", name: "Hũ" },
  { id: "u-can", code: "LON", name: "Lon" },
];

describe("group-unit-filter", () => {
  it("khi chưa chọn nhóm hàng hóa: hiển thị toàn bộ đơn vị tính", () => {
    const result = getCompatibleUnitOptions("", mockGroups, mockUnits);
    expect(result).toHaveLength(4);
    expect(result.map((r) => r.label)).toEqual(["Tính chai", "Hộp", "Hũ", "Lon"]);
  });

  it("khi chọn nhóm Rượu: chỉ hiển thị đơn vị đóng chai (Tính chai), loại bỏ Hộp, Hũ, Lon", () => {
    const result = getCompatibleUnitOptions("g-wine", mockGroups, mockUnits);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ value: "u-bottle", label: "Tính chai" });
  });

  it("khi chọn nhóm Bánh Kẹo & Socola: chỉ hiển thị Hộp, Hũ, loại bỏ Tính chai và Lon", () => {
    const result = getCompatibleUnitOptions("g-candy", mockGroups, mockUnits);
    expect(result.map((r) => r.label)).toEqual(["Hộp", "Hũ"]);
  });

  it("khi chọn nhóm Đặc Sản Việt Nam: hiển thị Hộp, Hũ, Lon, loại bỏ Tính chai", () => {
    const result = getCompatibleUnitOptions("g-specialty", mockGroups, mockUnits);
    expect(result.map((r) => r.label)).toEqual(["Hộp", "Hũ", "Lon"]);
  });

  it("khi chọn nhóm Bia & Nước giải khát: hiển thị Lon và Chai", () => {
    const result = getCompatibleUnitOptions("g-drink", mockGroups, mockUnits);
    expect(result.map((r) => r.label)).toEqual(["Tính chai", "Lon"]);
  });

  it("khi nhóm có cấu hình unitIds từ backend: lọc chính xác theo danh sách unitIds được map", () => {
    const customGroup: CategoryOption = { id: "g-custom", code: "CUSTOM", name: "Nhóm tùy chỉnh", unitIds: ["u-can"] };
    const result = getCompatibleUnitOptions("g-custom", [customGroup], mockUnits);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ value: "u-can", label: "Lon" });
  });

  it("khi chọn nhóm chưa có cấu hình riêng hoặc không khớp đơn vị đặc thù: trả về toàn bộ đơn vị tính", () => {
    const result = getCompatibleUnitOptions("g-other", mockGroups, mockUnits);
    expect(result).toHaveLength(4);
  });
});
