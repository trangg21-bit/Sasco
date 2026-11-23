import { describe, expect, it } from "vitest";
import { mergeImportedLines, toReceiptInput } from "@/features/receipts/receipt.form";

const imported = (skuId: string, quantity: number) => ({
  skuId,
  skuCode: skuId.toUpperCase(),
  skuName: skuId,
  quantity,
  unitCost: 1000,
  lotNo: null,
  expiryDate: null,
});

describe("luồng import và lưu phiếu nhập", () => {
  it("thêm dòng hợp lệ mới và cộng dồn dòng trùng SKU (không phân biệt hoa thường)", () => {
    const rows = [{ skuId: "sku-a", quantity: 5, unitCost: 1000, lotNo: "", expiryDate: "" }];
    const out = mergeImportedLines(rows, [imported("SKU-A", 2), imported("sku-b", 3)]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ skuId: "sku-a", quantity: 7 });
    expect(out[1]).toMatchObject({ skuId: "sku-b", quantity: 3, lotNo: "", expiryDate: "" });
  });

  it("dựng thân yêu cầu gửi API khi bấm Lưu phiếu nhập", () => {
    const input = toReceiptInput({
      warehouseId: "w1",
      supplierName: "NCC A",
      receiptDate: "2026-11-23",
      invoiceNo: "",
      note: "",
      lines: [{ skuId: "sku-a", quantity: "3", unitCost: 1500, lotNo: "", expiryDate: "" }],
    });
    expect(input).toEqual({
      warehouseId: "w1",
      supplierName: "NCC A",
      receiptDate: "2026-11-23",
      invoiceNo: null,
      note: "",
      lines: [{ skuId: "sku-a", quantity: 3, unitCost: 1500, lotNo: null, expiryDate: null }],
    });
  });
});
