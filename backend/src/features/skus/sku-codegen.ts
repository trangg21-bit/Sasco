import { BadRequestException } from "@nestjs/common";
import type { ProductAttribute } from "./entities/sku.entity";

export const MAX_VARIANTS = 500;
const MAX_SKU_CODE = 80;

export interface SkuVariant {
  code: string;
  name: string;
  attributes: Record<string, string>;
}

/** Bỏ dấu tiếng Việt, viết hoa, chỉ giữ chữ và số: "Đỏ tươi" → "DOTUOI". */
export function slugify(text: string): string {
  return text
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Sinh toàn bộ SKU từ các đặc tính của sản phẩm (tích Descartes của các giá trị).
 * Mã SKU = mã sản phẩm + giá trị từng đặc tính, nối bằng "-" (vd. `AO-S-DO`); không có đặc tính thì một SKU duy nhất mang mã sản phẩm.
 * Tên SKU = tên sản phẩm + giá trị (vd. "Áo thun - S, Đỏ").
 */
export function buildVariants(product: { code: string; name: string; attributes: ProductAttribute[] }): SkuVariant[] {
  if (product.attributes.length === 0) return [{ code: product.code, name: product.name, attributes: {} }];

  const slugs = product.attributes.map(a => {
    const codes = a.values.map(slugify);
    if (codes.some(c => c === "")) throw new BadRequestException(`Giá trị của đặc tính "${a.name}" phải có chữ hoặc số.`);
    if (new Set(codes).size !== codes.length) throw new BadRequestException(`Đặc tính "${a.name}" có hai giá trị cho cùng một mã SKU.`);
    return codes;
  });

  const total = product.attributes.reduce((n, a) => n * a.values.length, 1);
  if (total > MAX_VARIANTS) throw new BadRequestException(`Tổ hợp tạo ra ${total} SKU, tối đa ${MAX_VARIANTS} SKU mỗi lần.`);

  let variants: SkuVariant[] = [{ code: product.code, name: product.name, attributes: {} }];
  product.attributes.forEach((attribute, i) => {
    variants = variants.flatMap(v => attribute.values.map((value, j) => ({
      code: `${v.code}-${slugs[i]![j]}`,
      name: i === 0 ? `${v.name} - ${value}` : `${v.name}, ${value}`,
      attributes: { ...v.attributes, [attribute.name]: value },
    })));
  });
  const tooLong = variants.find(v => v.code.length > MAX_SKU_CODE);
  if (tooLong) throw new BadRequestException(`Mã SKU "${tooLong.code}" dài quá ${MAX_SKU_CODE} ký tự. Rút ngắn mã sản phẩm hoặc giá trị đặc tính.`);
  return variants;
}
