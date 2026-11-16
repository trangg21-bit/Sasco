import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId, notDeleted, softDelete, softDeleteColumns, updateAudit } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { PostgresError } from "../../admin/keys";
import { DatabaseService } from "../../database.service";
import { CATEGORY_CONFIG } from "./category.config";
import { CategoryInput, CategoryListQuery, CategoryOptionsQuery } from "./dto/category.dto";
import { CategoryKind, CategoryOption, CategoryView } from "./entities/category.entity";

const OPTIONS_LIMIT = 200;

/** Một service dùng chung cho cả ba danh mục; khác biệt nằm trong `CATEGORY_CONFIG`. Tên bảng / cột lấy từ cấu hình cố định, không từ người dùng. */
@Injectable()
export class CategoriesService {
  constructor(private readonly db: DatabaseService) {}

  private select(kind: CategoryKind) {
    const c = CATEGORY_CONFIG[kind];
    return `SELECT c.id, c.code, c.name, c.description, c.active${c.selectExtra}, (${c.usage})::int AS "usageCount",
      ${auditColumns("c")}, ${softDeleteColumns("c")} FROM sasco.${c.table} c ${c.join}`;
  }

  async list(kind: CategoryKind, query: CategoryListQuery): Promise<Page<CategoryView>> {
    const cfg = CATEGORY_CONFIG[kind];
    const values: unknown[] = [];
    const where = [notDeleted("c")];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replaceAll("?", `$${values.length}`)); };
    if (query.q) add("(c.code ILIKE ? OR c.name ILIKE ?)", likeContains(query.q));
    if (query.active !== undefined) add("c.active = ?", query.active);
    if (kind === CategoryKind.ProductGroups && query.productTypeId) add("c.product_type_id = ?", query.productTypeId);
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.${cfg.table} c WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${this.select(kind)} WHERE ${clause} ORDER BY ${orderBy(query.sorting, cfg.sortable, cfg.defaultOrder)}, c.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as CategoryView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  async get(kind: CategoryKind, id: string, client?: Pick<PoolClient, "query">): Promise<CategoryView> {
    const found = await (client ?? this.db.pool).query(`${this.select(kind)} WHERE c.id = $1 AND ${notDeleted("c")}`, [id]);
    if (!found.rowCount) throw new NotFoundException(`Không tìm thấy ${CATEGORY_CONFIG[kind].label}.`);
    return found.rows[0];
  }

  async create(actor: SessionUser, kind: CategoryKind, input: CategoryInput): Promise<CategoryView> {
    const cfg = CATEGORY_CONFIG[kind];
    return this.db.transaction(async client => {
      if (kind === CategoryKind.ProductGroups) await this.assertTypeUsable(client, String(input["productTypeId"]));
      const id = newEntityId();
      const columns = cfg.fields.map(f => f.column);
      const audit = insertAudit(columns.length + 3);
      try {
        await client.query(
          `INSERT INTO sasco.${cfg.table} (id, code, ${columns.join(", ")}, ${audit.columns})
           VALUES ($1, $2, ${columns.map((_, i) => `$${i + 3}`).join(", ")}, ${audit.values})`,
          [id, input["code"], ...cfg.fields.map(f => input[f.field]), actor.id],
        );
        if (kind === CategoryKind.ProductGroups && Array.isArray(input["unitIds"])) {
          for (const unitId of input["unitIds"] as string[]) {
            await client.query("INSERT INTO sasco.product_group_units (product_group_id, unit_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, unitId]);
          }
        }
      } catch (error) {
        throw this.duplicate(error, kind);
      }
      return this.get(kind, id, client);
    });
  }

  /** Sửa mọi trường trừ mã. Nhóm đổi sang loại khác thì loại mới phải đang dùng. */
  async update(actor: SessionUser, kind: CategoryKind, id: string, input: CategoryInput): Promise<CategoryView> {
    const cfg = CATEGORY_CONFIG[kind];
    return this.db.transaction(async client => {
      const current = await this.lock(client, kind, id);
      if (kind === CategoryKind.ProductGroups && input["productTypeId"] !== current["product_type_id"]) await this.assertTypeUsable(client, String(input["productTypeId"]));
      const assignments = cfg.fields.map((f, i) => `${f.column} = $${i + 2}`);
      await client.query(
        `UPDATE sasco.${cfg.table} SET ${assignments.join(", ")}, ${updateAudit(cfg.fields.length + 2)} WHERE id = $1`,
        [id, ...cfg.fields.map(f => input[f.field]), actor.id],
      );
      if (kind === CategoryKind.ProductGroups && Array.isArray(input["unitIds"])) {
        await client.query("DELETE FROM sasco.product_group_units WHERE product_group_id = $1", [id]);
        for (const unitId of input["unitIds"] as string[]) {
          await client.query("INSERT INTO sasco.product_group_units (product_group_id, unit_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, unitId]);
        }
      }
      return this.get(kind, id, client);
    });
  }

  async setActive(actor: SessionUser, kind: CategoryKind, id: string, active: boolean): Promise<CategoryView> {
    const cfg = CATEGORY_CONFIG[kind];
    return this.db.transaction(async client => {
      await this.lock(client, kind, id);
      await client.query(`UPDATE sasco.${cfg.table} SET active = $2, ${updateAudit(3)} WHERE id = $1`, [id, active, actor.id]);
      return this.get(kind, id, client);
    });
  }

  /** Xóa mềm; đang có sản phẩm (hoặc nhóm, với loại) dùng thì chỉ được ngưng dùng. */
  async remove(actor: SessionUser, kind: CategoryKind, id: string): Promise<void> {
    const cfg = CATEGORY_CONFIG[kind];
    await this.db.transaction(async client => {
      await this.lock(client, kind, id);
      const used = Number((await client.query(`SELECT (${cfg.usage})::int AS n FROM sasco.${cfg.table} c WHERE c.id = $1`, [id])).rows[0].n);
      if (used > 0) throw new ConflictException(`${this.capitalized(cfg.label)} đang được dùng (${used}), chỉ có thể ngưng dùng.`);
      await client.query(`UPDATE sasco.${cfg.table} SET ${softDelete(2)} WHERE id = $1`, [id, actor.id]);
    });
  }

  /** Mục đang dùng cho ô chọn ở màn hình khác. Nhóm chỉ hiện khi loại của nó cũng đang dùng, có thể lọc theo loại. */
  async options(kind: CategoryKind, query: CategoryOptionsQuery): Promise<CategoryOption[]> {
    const cfg = CATEGORY_CONFIG[kind];
    if (kind === CategoryKind.ProductGroups) {
      return (await this.db.pool.query(
        `SELECT c.id, c.code, c.name, c.product_type_id AS "productTypeId", t.name AS "productTypeName",
          COALESCE((SELECT array_agg(pgu.unit_id::text) FROM sasco.product_group_units pgu WHERE pgu.product_group_id = c.id), ARRAY[]::text[]) AS "unitIds"
         FROM sasco.product_groups c JOIN sasco.product_types t ON t.id = c.product_type_id
         WHERE c.active AND ${notDeleted("c")} AND t.active AND ${notDeleted("t")} AND ($1::uuid IS NULL OR c.product_type_id = $1)
         ORDER BY t.sort_order, t.name, c.sort_order, c.name LIMIT ${OPTIONS_LIMIT}`, [query.productTypeId ?? null])).rows;
    }
    if (kind === CategoryKind.Units && query.productGroupId) {
      const mapped = (await this.db.pool.query(
        `SELECT c.id, c.code, c.name
         FROM sasco.units c
         JOIN sasco.product_group_units pgu ON pgu.unit_id = c.id
         WHERE pgu.product_group_id = $1 AND c.active AND ${notDeleted("c")}
         ORDER BY ${cfg.defaultOrder} LIMIT ${OPTIONS_LIMIT}`, [query.productGroupId])).rows;
      if (mapped.length > 0) return mapped;
    }
    return (await this.db.pool.query(
      `SELECT c.id, c.code, c.name FROM sasco.${cfg.table} c WHERE c.active AND ${notDeleted("c")} ORDER BY ${cfg.defaultOrder} LIMIT ${OPTIONS_LIMIT}`)).rows;
  }

  /** Dùng cho module khác khi ghi sản phẩm: danh mục phải tồn tại và đang dùng. Trả về dòng của nó (nhóm kèm `product_type_id`, đơn vị kèm `name`). */
  async requireUsable(client: Pick<PoolClient, "query">, kind: CategoryKind, id: string): Promise<Record<string, string>> {
    const cfg = CATEGORY_CONFIG[kind];
    const found = await client.query(`SELECT c.* FROM sasco.${cfg.table} c WHERE c.id = $1 AND c.active AND ${notDeleted("c")}`, [id]);
    if (!found.rowCount) throw new BadRequestException(`${this.capitalized(cfg.label)} không tồn tại hoặc đã ngưng dùng.`);
    return found.rows[0];
  }

  private async lock(client: PoolClient, kind: CategoryKind, id: string): Promise<Record<string, unknown>> {
    const cfg = CATEGORY_CONFIG[kind];
    const found = await client.query(`SELECT * FROM sasco.${cfg.table} WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
    if (!found.rowCount) throw new NotFoundException(`Không tìm thấy ${cfg.label}.`);
    return found.rows[0];
  }

  private async assertTypeUsable(client: PoolClient, typeId: string) {
    await this.requireUsable(client, CategoryKind.ProductTypes, typeId);
  }

  private duplicate(error: unknown, kind: CategoryKind): unknown {
    if (typeof error === "object" && error !== null && "code" in error && error.code === PostgresError.Unique) {
      return new ConflictException(`Mã ${CATEGORY_CONFIG[kind].label} đã tồn tại.`);
    }
    return error;
  }

  private capitalized(text: string) { return text.charAt(0).toUpperCase() + text.slice(1); }
}
