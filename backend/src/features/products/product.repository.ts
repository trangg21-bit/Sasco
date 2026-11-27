import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { insertAudit, newEntityId, notDeleted, updateAudit } from "../../common/entities";
import { CategoriesService } from "../categories/categories.service";
import { CategoryKind } from "../categories/entities/category.entity";
import type { ProductAttribute } from "../skus/entities/sku.entity";

/** Dữ liệu ghi của một sản phẩm: loại hàng hóa và tên đơn vị đã được suy ra từ nhóm / đơn vị tính. */
export interface ProductRow {
  code: string;
  name: string;
  productGroupId: string;
  productTypeId: string;
  unitId: string;
  unitName: string;
  description: string;
  attributes: ProductAttribute[];
  image?: string | null;
}

/** Nhóm và đơn vị tính phải còn dùng; loại hàng hóa suy ra từ nhóm (và cũng phải còn dùng). */
export async function resolveCategories(
  categories: CategoriesService,
  client: Pick<PoolClient, "query">,
  productGroupId: string,
  unitId: string,
): Promise<{ productTypeId: string; unitName: string }> {
  const group = await categories.requireUsable(client, CategoryKind.ProductGroups, productGroupId);
  await categories.requireUsable(client, CategoryKind.ProductTypes, group["product_type_id"]!);
  const unit = await categories.requireUsable(client, CategoryKind.Units, unitId);
  return { productTypeId: group["product_type_id"]!, unitName: unit["name"]! };
}

/** Id sản phẩm chưa xóa có mã này (không phân biệt hoa thường), hoặc null. */
export async function findProductIdByCode(client: Pick<PoolClient, "query">, code: string): Promise<string | null> {
  const found = await client.query(`SELECT id FROM sasco.products WHERE lower(code) = lower($1) AND ${notDeleted()}`, [code]);
  return found.rows[0]?.id ?? null;
}

export async function insertProduct(client: Pick<PoolClient, "query">, actor: SessionUser, p: ProductRow): Promise<string> {
  const id = newEntityId();
  const audit = insertAudit(11);
  await client.query(
    `INSERT INTO sasco.products (id, code, name, unit, unit_id, product_type_id, product_group_id, description, attributes, image, ${audit.columns})
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, ${audit.values})`,
    [id, p.code, p.name, p.unitName, p.unitId, p.productTypeId, p.productGroupId, p.description, JSON.stringify(p.attributes), p.image ?? null, actor.id],
  );
  return id;
}

/** Cập nhật mọi trường của sản phẩm trừ mã. */
export async function updateProduct(client: Pick<PoolClient, "query">, actor: SessionUser, id: string, p: Omit<ProductRow, "code">): Promise<void> {
  await client.query(
    `UPDATE sasco.products SET name = $2, unit = $3, unit_id = $4, product_type_id = $5, product_group_id = $6, description = $7, attributes = $8::jsonb, image = $9, ${updateAudit(10)}
     WHERE id = $1`,
    [id, p.name, p.unitName, p.unitId, p.productTypeId, p.productGroupId, p.description, JSON.stringify(p.attributes), p.image ?? null, actor.id],
  );
}
