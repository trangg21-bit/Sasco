import { BadRequestException } from "@nestjs/common";
import type { ProductAttribute } from "./entities/sku.entity";

export const MAX_VARIANTS = 500;
const MAX_SKU_CODE = 80;

export interface SkuVariant {
  code: string;
  name: string;
  attributes: Record<string, string>;
  costPrice?: number | null;
  price?: number | null;
}

/** Bỏ dấu tiếng Việt, viết hoa, chỉ giữ chữ và số: "Đỏ tươi" → "DOTUOI". */
export function slugify(text: string): string {
  return text
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toUpperCase().replace(/[^A-Z0-9]/g, "");
}

interface AttributeOption {
  value: string;
  slug: string;
  costPrice?: number | null;
  price?: number | null;
}

interface AttributeGroup {
  name: string;
  options: AttributeOption[];
}

/**
 * Sinh toàn bộ SKU từ các đặc tính của sản phẩm (tích Descartes của các giá trị).
 * Mỗi giá trị đặc tính có thể mang giá nhập / giá bán riêng biệt.
 * Mã SKU = mã sản phẩm + giá trị từng đặc tính, nối bằng "-" (vd. `QUAN-DUI-M`).
 * Tên SKU = tên sản phẩm + giá trị (vd. "Quần đùi - M").
 * Không có đặc tính thì trả về 1 SKU duy nhất mang mã sản phẩm.
 */
export function buildVariants(product: { code: string; name: string; attributes: ProductAttribute[] }): SkuVariant[] {
  if (!product.attributes || product.attributes.length === 0) {
    return [{
      code: product.code,
      name: product.name,
      attributes: {},
      costPrice: null,
      price: null,
    }];
  }

  // Nhóm các dòng đặc tính theo tên (không phân biệt hoa thường để gộp)
  const groups: AttributeGroup[] = [];

  for (const a of product.attributes) {
    const rawName = a.name?.trim();
    if (!rawName) continue;

    const normName = rawName.toLowerCase();
    let group = groups.find(g => g.name.toLowerCase() === normName);
    if (!group) {
      group = { name: rawName, options: [] };
      groups.push(group);
    }

    for (const rawVal of a.values ?? []) {
      const cleanVal = typeof rawVal === "string" ? rawVal.trim() : String(rawVal).trim();
      if (!cleanVal) continue;

      const slug = slugify(cleanVal);
      if (!slug) throw new BadRequestException(`Giá trị của đặc tính "${group.name}" phải có chữ hoặc số.`);
      if (group.options.some(o => o.slug === slug)) {
        throw new BadRequestException(`Đặc tính "${group.name}" có hai giá trị cho cùng một mã SKU: "${cleanVal}".`);
      }

      group.options.push({
        value: cleanVal,
        slug,
        costPrice: a.costPrice ?? null,
        price: a.price ?? null,
      });
    }
  }

  // Nếu không có nhóm đặc tính nào có giá trị hợp lệ
  const activeGroups = groups.filter(g => g.options.length > 0);
  if (activeGroups.length === 0) {
    return [{
      code: product.code,
      name: product.name,
      attributes: {},
      costPrice: null,
      price: null,
    }];
  }

  const total = activeGroups.reduce((acc, g) => acc * g.options.length, 1);
  if (total > MAX_VARIANTS) {
    throw new BadRequestException(`Tổ hợp tạo ra ${total} SKU, tối đa ${MAX_VARIANTS} SKU mỗi lần.`);
  }

  let variants: SkuVariant[] = [{
    code: product.code,
    name: product.name,
    attributes: {},
    costPrice: null,
    price: null,
  }];

  for (let i = 0; i < activeGroups.length; i++) {
    const group = activeGroups[i];
    variants = variants.flatMap(v => group.options.map(opt => ({
      code: `${v.code}-${opt.slug}`,
      name: i === 0 ? `${v.name} - ${opt.value}` : `${v.name}, ${opt.value}`,
      attributes: { ...v.attributes, [group.name]: opt.value },
      costPrice: opt.costPrice ?? v.costPrice ?? null,
      price: opt.price ?? v.price ?? null,
    })));
  }

  const tooLong = variants.find(v => v.code.length > MAX_SKU_CODE);
  if (tooLong) {
    throw new BadRequestException(`Mã SKU "${tooLong.code}" dài quá ${MAX_SKU_CODE} ký tự. Rút ngắn mã sản phẩm hoặc giá trị đặc tính.`);
  }

  return variants;
}
