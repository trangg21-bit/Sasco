import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { readSheetRows } from "../../common/excel";
import { downloadProductImage } from "../../common/download-product-image";
import { auditColumns, notDeleted, softDelete, softDeleteColumns, updateAudit } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { StorageService, UploadedFileDto } from "../../common/storage.service";
import { CategoriesService } from "../categories/categories.service";
import { CategoryKind, CategoryOption } from "../categories/entities/category.entity";
import { SkusService } from "../skus/skus.service";
import { ImportProductInput, ImportQuery, ProductFilterQuery, ProductInput, ProductListQuery, UpdateProductInput } from "./dto/product.dto";
import { ProductStatus, ProductSkuView, ProductSummary, ProductView } from "./entities/product.entity";
import { findProductIdByCode, insertProduct, resolveCategories, updateProduct } from "./product.repository";
import { buildProductExport, buildProductImportTemplate, GroupRef, parseProductRows, ProductImportResult, resolveProductRows, TypeRef, UnitRef } from "./products.excel";

/** Câu SELECT sản phẩm; `extraColumns` / `extraJoin` để thêm cột (vd. tên người tạo khi xuất Excel). */
const select = (extraColumns = "", extraJoin = "") => `SELECT p.id, p.code, p.name, p.image, p.unit, p.unit_id AS "unitId",
  -- Sản phẩm tạo trước khi có danh mục chưa có đơn vị tính theo danh mục: dùng tên đã lưu
  COALESCE(u.name, p.unit) AS "unitName",
  p.product_type_id AS "productTypeId", pt.name AS "productTypeName", p.product_group_id AS "productGroupId", pg.name AS "productGroupName",
  p.description, p.attributes, CASE WHEN p.active THEN '${ProductStatus.Active}' ELSE '${ProductStatus.Discontinued}' END AS status,
  (SELECT count(*)::int FROM sasco.skus s WHERE s.product_id = p.id AND s.deleted_at IS NULL) AS "skuCount",
  ${auditColumns("p")}, ${softDeleteColumns("p")}${extraColumns}
  FROM sasco.products p
  LEFT JOIN sasco.units u ON u.id = p.unit_id
  LEFT JOIN sasco.product_types pt ON pt.id = p.product_type_id
  LEFT JOIN sasco.product_groups pg ON pg.id = p.product_group_id${extraJoin}`;

const FROM = `FROM sasco.products p
  LEFT JOIN sasco.units u ON u.id = p.unit_id
  LEFT JOIN sasco.product_types pt ON pt.id = p.product_type_id
  LEFT JOIN sasco.product_groups pg ON pg.id = p.product_group_id`;

/** Cột client được phép sắp xếp → biểu thức SQL ("skuCount" là alias của SELECT). */
const SORTABLE = {
  code: "p.code", name: "p.name", productTypeName: "pt.name", productGroupName: "pg.name", unitName: "COALESCE(u.name, p.unit)",
  skuCount: `"skuCount"`, status: "p.active", createdAt: "p.created_at", updatedAt: "p.updated_at",
};

const MAX_EXPORT_ROWS = 5000;

@Injectable()
export class ProductsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly categories: CategoriesService,
    private readonly skus: SkusService,
    private readonly storage: StorageService,
  ) {}

  uploadImage(file: UploadedFileDto): Promise<string> {
    return this.storage.uploadProductImage(file);
  }

  /* ───────────── Đọc ───────────── */

  /** Điều kiện lọc dùng chung cho danh sách, tổng hợp KPI và xuất Excel. `withStatus: false` để KPI đếm đủ các trạng thái. */
  private filters(query: ProductFilterQuery, withStatus: boolean) {
    const values: unknown[] = [];
    const where = [notDeleted("p")];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replaceAll("?", `$${values.length}`)); };
    if (query.q) add("(p.code ILIKE ? OR p.name ILIKE ?)", likeContains(query.q));
    if (query.productTypeId) add("p.product_type_id = ?", query.productTypeId);
    if (query.productGroupId) add("p.product_group_id = ?", query.productGroupId);
    if (query.unitId) add("p.unit_id = ?", query.unitId);
    if (withStatus && query.status) add("p.active = ?", query.status === ProductStatus.Active);
    return { values, clause: where.join(" AND ") };
  }

  async list(query: ProductListQuery): Promise<Page<ProductView>> {
    const { values, clause } = this.filters(query, true);
    const total = Number((await this.db.pool.query(`SELECT count(*) ${FROM} WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${select()} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "p.created_at DESC")}, p.id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as ProductView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  /** Số liệu cho các thẻ KPI theo bộ lọc đang áp dụng (không tính lọc trạng thái để thấy đủ cả Kích hoạt và Ngừng bán). */
  async summary(query: ProductFilterQuery): Promise<ProductSummary> {
    const { values, clause } = this.filters(query, false);
    const result = await this.db.pool.query(
      `WITH filtered AS (SELECT p.id, p.active ${FROM} WHERE ${clause})
       SELECT count(*)::int AS total, (count(*) FILTER (WHERE active))::int AS active, (count(*) FILTER (WHERE NOT active))::int AS discontinued,
         (SELECT count(*)::int FROM sasco.skus s JOIN filtered f ON f.id = s.product_id WHERE s.deleted_at IS NULL) AS "skuCount"
       FROM filtered`, values);
    return result.rows[0];
  }

  async get(id: string, client?: Pick<PoolClient, "query">): Promise<ProductView> {
    const db = client ?? this.db.pool;
    const found = await db.query(`${select()} WHERE p.id = $1 AND ${notDeleted("p")}`, [id]);
    if (!found.rowCount) throw new NotFoundException("Không tìm thấy sản phẩm.");
    const skus = await db.query(`SELECT id, code, name, attributes, barcode, active, price, cost_price AS "costPrice" FROM sasco.skus WHERE product_id = $1 AND ${notDeleted()} ORDER BY code`, [id]);
    return { ...found.rows[0], skus: skus.rows as ProductSkuView[] };
  }

  /** Danh mục đang dùng cho form sản phẩm, kiểm tra quyền sản phẩm thay vì quyền danh mục. */
  categoryOptions(kind: CategoryKind, query: { productTypeId?: string | undefined }): Promise<CategoryOption[]> { return this.categories.options(kind, query); }

  /* ───────────── Ghi ───────────── */

  /** Tạo sản phẩm (mã chưa tồn tại). `generateSkus` thì sinh luôn SKU từ đặc tính. */
  async create(actor: SessionUser, input: ProductInput): Promise<ProductView> {
    return this.db.transaction(async client => {
      const { id } = await this.insertOne(client, actor, input);
      return this.get(id, client);
    });
  }

  async update(actor: SessionUser, id: string, input: UpdateProductInput): Promise<ProductView> {
    return this.db.transaction(async client => {
      const current = await client.query(`SELECT code, product_group_id AS "productGroupId", unit_id AS "unitId" FROM sasco.products WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
      if (!current.rowCount) throw new NotFoundException("Không tìm thấy sản phẩm.");
      const { productTypeId, unitName } = await this.resolveChanged(client, current.rows[0], input);
      await updateProduct(client, actor, id, { name: input.name, productGroupId: input.productGroupId, productTypeId, unitId: input.unitId, unitName, description: input.description, attributes: input.attributes, image: input.image ?? null });

      if (input.attributes && input.attributes.length > 0) {
        await this.skus.insertVariants(client, actor, id, {
          code: current.rows[0].code,
          name: input.name,
          attributes: input.attributes,
        });
      }

      return this.get(id, client);
    });
  }

  /** Kích hoạt / Ngừng bán. Ngừng bán thì các SKU của sản phẩm cũng ngừng dùng; kích hoạt lại không tự bật lại SKU. */
  async setStatus(actor: SessionUser, id: string, status: ProductStatus): Promise<ProductView> {
    return this.db.transaction(async client => {
      const found = await client.query(`SELECT id FROM sasco.products WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
      if (!found.rowCount) throw new NotFoundException("Không tìm thấy sản phẩm.");
      await client.query(`UPDATE sasco.products SET active = $2, ${updateAudit(3)} WHERE id = $1`, [id, status === ProductStatus.Active, actor.id]);
      if (status === ProductStatus.Discontinued) {
        await client.query(`UPDATE sasco.skus SET active = false, ${updateAudit(2)} WHERE product_id = $1 AND active AND ${notDeleted()}`, [id, actor.id]);
      }
      return this.get(id, client);
    });
  }

  /** Xóa mềm sản phẩm cùng các SKU của nó; SKU đã dùng (RFID, phiếu nhập, tồn kho) thì chỉ được Ngừng bán. */
  async remove(actor: SessionUser, id: string): Promise<void> {
    await this.db.transaction(async client => {
      const found = await client.query(`SELECT id FROM sasco.products WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
      if (!found.rowCount) throw new NotFoundException("Không tìm thấy sản phẩm.");
      const used = Number((await client.query(
        `SELECT (SELECT count(*) FROM sasco.rfid_tags t JOIN sasco.skus s ON s.id = t.sku_id WHERE s.product_id = $1)
              + (SELECT count(*) FROM sasco.receipt_lines l JOIN sasco.skus s ON s.id = l.sku_id WHERE s.product_id = $1)
              + (SELECT count(*) FROM sasco.inventory_balances b JOIN sasco.skus s ON s.id = b.sku_id WHERE s.product_id = $1) AS n`, [id])).rows[0].n);
      if (used > 0) throw new ConflictException("Sản phẩm đã có RFID, phiếu nhập hoặc tồn kho, chỉ có thể Ngừng bán.");
      await client.query(`UPDATE sasco.skus SET ${softDelete(2)} WHERE product_id = $1 AND ${notDeleted()}`, [id, actor.id]);
      await client.query(`UPDATE sasco.products SET ${softDelete(2)} WHERE id = $1`, [id, actor.id]);
    });
  }

  /* ───────────── Import / Export Excel ───────────── */

  /** Kiểm tra file Excel và trả về các dòng hợp lệ + lỗi theo dòng. Chưa ghi gì vào database. */
  async importCheck(buffer: Buffer, query: ImportQuery): Promise<ProductImportResult> {
    const parsed = parseProductRows(await readSheetRows(buffer));
    const codes = (pick: (p: (typeof parsed.parsed)[number]) => string) => [...new Set(parsed.parsed.map(p => pick(p).toLowerCase()))];
    const lookup = async <T>(table: string, cols: string, codesList: string[], map: (r: Record<string, string>) => T) => {
      const found = await this.db.pool.query(`SELECT lower(code) AS code, ${cols} FROM sasco.${table} WHERE active AND ${notDeleted()} AND lower(code) = ANY($1::text[])`, [codesList]);
      return new Map(found.rows.map(r => [r.code as string, map(r)]));
    };
    const [types, groups, units, existing] = await Promise.all([
      lookup<TypeRef>("product_types", "id", codes(p => p.typeCode), r => ({ id: r["id"]! })),
      lookup<GroupRef>("product_groups", "id, name, product_type_id", codes(p => p.groupCode), r => ({ id: r["id"]!, name: r["name"]!, productTypeId: r["product_type_id"]! })),
      lookup<UnitRef>("units", "id, name", codes(p => p.unitCode), r => ({ id: r["id"]!, name: r["name"]! })),
      this.db.pool.query(`SELECT lower(code) AS code FROM sasco.products WHERE ${notDeleted()} AND lower(code) = ANY($1::text[])`, [codes(p => p.product.code)]),
    ]);
    return resolveProductRows(parsed, { types, groups, units, existingCodes: new Set(existing.rows.map(r => r.code as string)) }, query.duplicates);
  }

  /** Ghi các dòng đã kiểm tra trong MỘT giao dịch: mã đã tồn tại hoặc lỗi bất ngờ thì không ghi dòng nào. */
  async importCommit(actor: SessionUser, rows: ImportProductInput[]): Promise<{ created: number; skusCreated: number }> {
    const codes = rows.map(r => r.code.toLowerCase());
    if (new Set(codes).size !== codes.length) throw new BadRequestException("Có mã sản phẩm trùng nhau trong danh sách.");
    const uploaded = new Map<string, string>();
    try {
      for (const row of rows) {
        if (!row.imageUrl || uploaded.has(row.imageUrl)) continue;
        try {
          const file = await downloadProductImage(row.imageUrl);
          uploaded.set(row.imageUrl, await this.storage.uploadProductImage(file));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Không tải được ảnh.";
          throw new BadRequestException(`Ảnh sản phẩm ${row.code}: ${message}`);
        }
      }
      return await this.db.transaction(async client => {
        let skusCreated = 0;
        for (const row of rows) {
          const image = row.imageUrl ? uploaded.get(row.imageUrl) ?? null : row.image ?? null;
          skusCreated += (await this.insertOne(client, actor, { ...row, image }, row.salePrice)).skusCreated;
        }
        return { created: rows.length, skusCreated };
      });
    } catch (error) {
      await Promise.allSettled([...uploaded.values()].map(url => this.storage.removeProductImage(url)));
      throw error;
    }
  }

  importTemplate() { return buildProductImportTemplate(); }

  async export(query: ProductFilterQuery): Promise<Buffer> {
    const { values, clause } = this.filters(query, true);
    const rows = (await this.db.pool.query(
      `${select(`, uc.name AS "createdByName"`, " JOIN sasco.users uc ON uc.id = p.created_by")} WHERE ${clause}
       ORDER BY ${orderBy(query.sorting, SORTABLE, "p.code")}, p.id LIMIT ${MAX_EXPORT_ROWS}`, values)).rows as (ProductView & { createdByName: string })[];
    return buildProductExport(rows.map(r => ({
      code: r.code, name: r.name, productTypeName: r.productTypeName, productGroupName: r.productGroupName, unitName: r.unitName, status: r.status,
      skuCount: r.skuCount, description: r.description, attributes: r.attributes, createdByName: r.createdByName, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })));
  }

  /* ───────────── Nội bộ ───────────── */

  /** Thêm một sản phẩm (mã phải chưa có) và tự động sinh SKU cho sản phẩm. Trả về id và số SKU đã tạo. */
  private async insertOne(client: PoolClient, actor: SessionUser, input: ProductInput, salePrice?: number): Promise<{ id: string; skusCreated: number }> {
    if (await findProductIdByCode(client, input.code)) throw new ConflictException(`Mã sản phẩm "${input.code}" đã tồn tại.`);
    const { productTypeId, unitName } = await resolveCategories(this.categories, client, input.productGroupId, input.unitId);
    const id = await insertProduct(client, actor, { code: input.code, name: input.name, productGroupId: input.productGroupId, productTypeId, unitId: input.unitId, unitName, description: input.description, attributes: input.attributes, image: input.image ?? null });
    const skusCreated = (await this.skus.insertVariants(client, actor, id, { code: input.code, name: input.name, attributes: input.attributes }, salePrice)).created;
    return { id, skusCreated };
  }

  /** Chỉ kiểm tra lại danh mục khi nhóm hoặc đơn vị tính thật sự đổi (sản phẩm đang dùng danh mục đã ngưng dùng vẫn sửa được các trường khác). */
  private async resolveChanged(client: PoolClient, current: { productGroupId: string | null; unitId: string | null }, input: UpdateProductInput) {
    if (input.productGroupId === current.productGroupId && input.unitId === current.unitId) {
      const group = await client.query("SELECT product_type_id FROM sasco.product_groups WHERE id = $1", [input.productGroupId]);
      const unit = await client.query("SELECT name FROM sasco.units WHERE id = $1", [input.unitId]);
      return { productTypeId: group.rows[0].product_type_id as string, unitName: unit.rows[0].name as string };
    }
    return resolveCategories(this.categories, client, input.productGroupId, input.unitId);
  }
}
