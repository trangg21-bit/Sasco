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
 * Sinh SKU từ sản phẩm:
 * - Mã SKU = mã sản phẩm (không nối thêm hậu tố)
 * - Tên SKU = tên sản phẩm
 * - Đặc tính = các cặp tên đặc tính và giá trị
 */
export function buildVariants(product: { code: string; name: string; attributes: ProductAttribute[] }): SkuVariant[] {
  const attributes: Record<string, string> = {};
  for (const a of product.attributes ?? []) {
    if (a.name && a.values && a.values.length > 0) {
      attributes[a.name] = a.values.join(", ");
    }
  }

  return [{
    code: product.code,
    name: product.name,
    attributes,
  }];
}
