import { ExcelImportDialog } from "@/components/app/ExcelImportDialog";
import { MAX_PRODUCT_IMPORT_ROWS } from "@/constants/product.constants";
import { useDownloadProductImportTemplate, useImportProductsCheck, useImportProductsCommit } from "@/hooks/product.hooks";
import { ImportDuplicate, type ImportedProduct, type ImportProductInput } from "@/types/product.types";

/** Dòng import → thân yêu cầu ghi (bỏ số dòng và tên danh mục chỉ để hiển thị). */
const toInput = (row: ImportedProduct): ImportProductInput => ({
  code: row.code, name: row.name, productGroupId: row.productGroupId, unitId: row.unitId,
  description: row.description, attributes: row.attributes, generateSkus: true,
  ...(row.salePrice !== undefined && { salePrice: row.salePrice }),
  ...(row.imageUrl && { imageUrl: row.imageUrl }),
});

/** Import sản phẩm từ file Excel: kiểm tra, xem lỗi theo dòng, rồi xác nhận mới ghi các dòng hợp lệ. */
export function ProductImportDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const check = useImportProductsCheck();
  const template = useDownloadProductImportTemplate();
  const commit = useImportProductsCommit(onDone);
  return (
    <ExcelImportDialog open={open} onOpenChange={onOpenChange} title="Import sản phẩm"
      description={`Dùng file mẫu Excel (tối đa ${MAX_PRODUCT_IMPORT_ROWS.toLocaleString("vi-VN")} dòng). SASCO tự sinh SKU, áp dụng giá bán theo từng dòng và lưu liên kết ảnh để hiển thị. Mã sản phẩm đã tồn tại được bỏ qua.`}
      defaultDuplicate={ImportDuplicate.Skip} check={check} template={template}
      validCount={(r) => r.rows.length}
      applyLabel={(r) => `Thêm ${r.rows.length.toLocaleString("vi-VN")} sản phẩm`}
      applying={commit.isPending}
      onApply={(r, close) => commit.mutate(r.rows.map(toInput), { onSuccess: close })} />
  );
}
