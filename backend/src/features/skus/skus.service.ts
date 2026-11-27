import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId, notDeleted, softDelete, softDeleteColumns, updateAudit } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { CategoriesService } from "../categories/categories.service";
import { CategoryKind } from "../categories/entities/category.entity";
import { GenerateSkuInput, SkuListQuery, UpdateSkuInput } from "./dto/sku.dto";
import { Product, ProductAttribute, SkuOption, SkuView } from "./entities/sku.entity";
import { findProductIdByCode, insertProduct, resolveCategories, updateProduct } from "../products/product.repository";
import { buildVariants } from "./sku-codegen";

const SELECT = `SELECT s.id, s.product_id AS "productId", p.code AS "productCode", p.name AS "productName", u.name AS unit, pt.name AS "productTypeName", pg.name AS "productGroupName",
  s.code, s.name, s.attributes, s.barcode, s.active, s.price, s.cost_price AS "costPrice", ${auditColumns("s")}, ${softDeleteColumns("s")}
  FROM sasco.skus s JOIN sasco.products p ON p.id = s.product_id
  LEFT JOIN sasco.product_types pt ON pt.id = p.product_type_id
  LEFT JOIN sasco.product_groups pg ON pg.id = p.product_group_id
  LEFT JOIN sasco.units u ON u.id = p.unit_id`;

/** Cột client được phép sắp xếp → biểu thức SQL. */
const SORTABLE = {
  code: "s.code", name: "s.name", productName: "p.name", barcode: "s.barcode", active: "s.active", price: "s.price", costPrice: "s.cost_price", createdAt: "s.created_at", updatedAt: "s.updated_at",
};

const OPTIONS_LIMIT = 20;

@Injectable()
export class SkusService {
  constructor(private readonly db: DatabaseService, private readonly categories: CategoriesService) {}

  async list(query: SkuListQuery): Promise<Page<SkuView>> {
    const values: unknown[] = [];
    const where = [notDeleted("s")];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replaceAll("?", `$${values.length}`)); };
    if (query.q) add("(s.code ILIKE ? OR s.name ILIKE ? OR p.code ILIKE ? OR s.barcode ILIKE ?)", likeContains(query.q));
    if (query.productId) add("s.product_id = ?", query.productId);
    if (query.active !== undefined) add("s.active = ?", query.active);
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.skus s JOIN sasco.products p ON p.id = s.product_id WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${SELECT} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "s.code")}, s.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as SkuView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  async get(id: string, client?: Pick<PoolClient, "query">): Promise<SkuView> {
    const found = await (client ?? this.db.pool).query(`${SELECT} WHERE s.id = $1 AND ${notDeleted("s")}`, [id]);
    if (!found.rowCount) throw new NotFoundException("Không tìm thấy SKU.");
    return found.rows[0];
  }

  /** Tra cứu SKU chính xác theo mã barcode (chuỗi, bảo toàn số 0 đầu, hỗ trợ máy quét). */
  async findByBarcode(barcode: string): Promise<SkuView> {
    const clean = barcode.trim();
    if (!clean) throw new BadRequestException("Mã barcode không được để trống.");
    const rows = (await this.db.pool.query(
      `${SELECT} WHERE s.barcode = $1 AND ${notDeleted("s")}`, [clean]
    )).rows as SkuView[];
    if (rows.length === 0) throw new NotFoundException(`Không tìm thấy SKU với mã barcode "${clean}".`);
    if (rows.length > 1) throw new ConflictException(`Mã barcode "${clean}" trùng lặp với ${rows.length} SKU.`);
    const item = rows[0];
    if (!item.active) throw new BadRequestException(`SKU "${item.code} - ${item.name}" đã ngừng hoạt động.`);
    return item;
  }

  /** Các sản phẩm (cho bộ lọc theo sản phẩm). */
  async products(): Promise<Pick<Product, "id" | "code" | "name" | "unit" | "attributes">[]> {
    return (await this.db.pool.query(`SELECT id, code, name, unit, attributes FROM sasco.products WHERE ${notDeleted()} ORDER BY code LIMIT 500`)).rows;
  }

  /** Danh mục đang dùng (loại / nhóm / đơn vị tính) cho ô chọn khi tạo SKU, kiểm tra quyền SKU thay vì quyền danh mục. */
  categoryOptions(kind: CategoryKind, query: { productTypeId?: string | undefined }) { return this.categories.options(kind, query); }

  /** SKU đang hoạt động khớp từ khóa (mã / tên), cho ô chọn SKU ở màn hình khác. */
  async options(q: string | undefined): Promise<SkuOption[]> {
    return (await this.db.pool.query(
      `SELECT id, code, name FROM sasco.skus WHERE active AND ${notDeleted()} AND ($1::text IS NULL OR code ILIKE $1 OR name ILIKE $1)
       ORDER BY code LIMIT ${OPTIONS_LIMIT}`, [q ? likeContains(q) : null])).rows;
  }

  /**
   * Tạo mới sản phẩm (hoặc cập nhật nếu mã đã có) rồi tự động sinh các SKU còn thiếu từ đặc tính.
   * SKU đã tồn tại (theo mã) được giữ nguyên và tính vào `skipped`.
   */
  async generate(actor: SessionUser, input: GenerateSkuInput): Promise<{ productId: string; created: number; skipped: number }> {
    buildVariants({ code: input.productCode, name: input.productName, attributes: input.attributes }); // báo lỗi tổ hợp sớm, trước khi mở giao dịch
    return this.db.transaction(async client => {
      const { productTypeId, unitName } = await resolveCategories(this.categories, client, input.productGroupId, input.unitId);
      const row = { name: input.productName, productGroupId: input.productGroupId, productTypeId, unitId: input.unitId, unitName, description: input.description, attributes: input.attributes };
      let productId = await findProductIdByCode(client, input.productCode);
      if (productId) await updateProduct(client, actor, productId, row);
      else productId = await insertProduct(client, actor, { code: input.productCode, ...row });
      return { productId, ...(await this.insertVariants(client, actor, productId, { code: input.productCode, name: input.productName, attributes: input.attributes })) };
    });
  }

  /**
   * Sinh các SKU còn thiếu của một sản phẩm từ đặc tính (tích Descartes các giá trị). SKU đã có (theo mã) giữ nguyên.
   * Gọi trong giao dịch của sản phẩm (tạo SKU tự động, thêm / import sản phẩm).
   */
  async insertVariants(client: Pick<PoolClient, "query">, actor: SessionUser, productId: string, product: { code: string; name: string; attributes: ProductAttribute[] }, salePrice?: number): Promise<{ created: number; skipped: number }> {
    const variants = buildVariants(product);
    const audit = insertAudit(8);
    const inserted = await client.query(
      `INSERT INTO sasco.skus (id, product_id, code, name, attributes, cost_price, price, ${audit.columns})
       SELECT u.id, $1::uuid, u.code, u.name, u.attributes::jsonb, u.cost_price::numeric, u.price::numeric, ${audit.values}
       FROM unnest($2::uuid[], $3::varchar[], $4::varchar[], $5::text[], $6::numeric[], $7::numeric[]) AS u(id, code, name, attributes, cost_price, price)
       ON CONFLICT (lower(code)) WHERE deleted_at IS NULL
       DO UPDATE SET
         name = EXCLUDED.name,
         attributes = EXCLUDED.attributes,
         cost_price = COALESCE(EXCLUDED.cost_price, sasco.skus.cost_price),
         price = COALESCE(EXCLUDED.price, sasco.skus.price),
         updated_by = $8,
         updated_at = now()
       WHERE sasco.skus.product_id = EXCLUDED.product_id
       RETURNING (xmax = 0) AS is_new`,
      [
        productId,
        variants.map(newEntityId),
        variants.map(v => v.code),
        variants.map(v => v.name),
        variants.map(v => JSON.stringify(v.attributes)),
        variants.map(v => v.costPrice ?? null),
        variants.map(v => salePrice ?? v.price ?? null),
        actor.id,
      ]);
    if (inserted.rows.length !== variants.length)
      throw new ConflictException("Mã SKU được sinh đã thuộc sản phẩm khác.");
    const created = inserted.rows.filter(r => r.is_new).length;
    return { created, skipped: variants.length - created };
  }

  async update(actor: SessionUser, id: string, input: UpdateSkuInput): Promise<SkuView> {
    return this.db.transaction(async client => {
      const found = await client.query(`SELECT id FROM sasco.skus WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
      if (!found.rowCount) throw new NotFoundException("Không tìm thấy SKU.");
      await client.query(`UPDATE sasco.skus SET name = $2, barcode = $3, active = COALESCE($4, active), ${updateAudit(5)} WHERE id = $1`, [id, input.name, input.barcode, input.active ?? null, actor.id]);
      return this.get(id, client);
    });
  }

  async updatePrice(
    actor: SessionUser,
    id: string,
    prices: { price?: number | null; costPrice?: number | null } | number | null,
  ): Promise<SkuView> {
    const p = typeof prices === "object" && prices !== null && ("price" in prices || "costPrice" in prices)
      ? prices
      : { price: prices as number | null };

    if (p.price !== undefined && p.price !== null && (p.price <= 0 || !Number.isInteger(p.price)))
      throw new BadRequestException("Giá bán phải là số nguyên dương (VND).");
    if (p.costPrice !== undefined && p.costPrice !== null && (p.costPrice < 0 || !Number.isInteger(p.costPrice)))
      throw new BadRequestException("Giá nhập phải là số nguyên không âm (VND).");

    return this.db.transaction(async client => {
      const found = await client.query(`SELECT id FROM sasco.skus WHERE id = $1 AND ${notDeleted()}`, [id]);
      if (!found.rowCount) throw new NotFoundException("Không tìm thấy SKU.");

      const sets: string[] = [];
      const vals: unknown[] = [id];

      if (p.price !== undefined) {
        vals.push(p.price);
        sets.push(`price = $${vals.length}`);
      }
      if (p.costPrice !== undefined) {
        vals.push(p.costPrice);
        sets.push(`cost_price = $${vals.length}`);
      }
      vals.push(actor.id);
      sets.push(updateAudit(vals.length));

      await client.query(`UPDATE sasco.skus SET ${sets.join(", ")} WHERE id = $1`, vals);
      return this.get(id, client);
    });
  }

  /** Xóa mềm; SKU đã có RFID, phiếu nhập hoặc tồn kho thì chỉ được ngưng dùng. */
  async remove(actor: SessionUser, id: string): Promise<void> {
    await this.db.transaction(async client => {
      const found = await client.query(`SELECT id FROM sasco.skus WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
      if (!found.rowCount) throw new NotFoundException("Không tìm thấy SKU.");
      const used = Number((await client.query(
        `SELECT (SELECT count(*) FROM sasco.rfid_tags WHERE sku_id = $1) + (SELECT count(*) FROM sasco.receipt_lines WHERE sku_id = $1)
              + (SELECT count(*) FROM sasco.inventory_balances WHERE sku_id = $1) AS n`, [id])).rows[0].n);
      if (used > 0) throw new ConflictException("SKU đã được dùng (RFID, phiếu nhập hoặc tồn kho), chỉ có thể ngưng dùng.");
      await client.query(`UPDATE sasco.skus SET ${softDelete(2)} WHERE id = $1`, [id, actor.id]);
    });
  }

  /** Dùng cho module khác khi ghi: mọi SKU phải tồn tại và đang hoạt động. */
  async assertUsable(client: Pick<PoolClient, "query">, skuIds: string[]): Promise<void> {
    const unique = [...new Set(skuIds)];
    if (unique.length === 0) return;
    const found = await client.query(`SELECT id FROM sasco.skus WHERE id = ANY($1::uuid[]) AND active AND ${notDeleted()}`, [unique]);
    if (found.rowCount !== unique.length) throw new BadRequestException("Có SKU không tồn tại hoặc đã ngưng dùng.");
  }

  /** Tra SKU đang hoạt động theo mã hoặc ID (không phân biệt hoa thường), dùng khi import file. Khóa kết quả là tham chiếu viết thường. */
  async resolveRefs(refs: string[]): Promise<Map<string, SkuOption>> {
    const lower = [...new Set(refs.map(r => r.toLowerCase()))];
    const rows = (await this.db.pool.query(
      `SELECT id, code, name FROM sasco.skus WHERE active AND ${notDeleted()} AND (lower(code) = ANY($1::text[]) OR id::text = ANY($1::text[]))`, [lower])).rows as SkuOption[];
    const map = new Map<string, SkuOption>();
    for (const r of rows) { map.set(r.code.toLowerCase(), r); map.set(r.id.toLowerCase(), r); }
    return map;
  }
}
