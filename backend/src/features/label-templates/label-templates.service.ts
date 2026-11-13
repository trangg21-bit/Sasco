import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId, notDeleted, softDelete, softDeleteColumns, updateAudit } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { LabelTemplateInput, LabelTemplateListQuery } from "./dto/label-template.dto";
import { LabelTemplate } from "./entities/label-template.entity";

const SELECT = `SELECT t.id, t.code, t.name, t.description, t.width_mm::float8 AS "widthMm", t.height_mm::float8 AS "heightMm",
  t.layout, t.is_default AS "isDefault", t.active,
  (SELECT count(*)::int FROM sasco.rfid_tags r WHERE r.label_template_id = t.id) AS "rfidCount",
  ${auditColumns("t")}, ${softDeleteColumns("t")}
  FROM sasco.label_templates t`;

/** Cột client được phép sắp xếp → biểu thức SQL ("rfidCount" là alias của SELECT). */
const SORTABLE = {
  code: "t.code", name: "t.name", widthMm: "t.width_mm, t.height_mm", isDefault: "t.is_default", active: "t.active",
  rfidCount: `"rfidCount"`, createdAt: "t.created_at", updatedAt: "t.updated_at",
};

@Injectable()
export class LabelTemplatesService {
  constructor(private readonly db: DatabaseService) {}

  async list(query: LabelTemplateListQuery): Promise<Page<LabelTemplate>> {
    const where = [notDeleted("t")];
    const values: unknown[] = [];
    if (query.q) { values.push(likeContains(query.q)); where.push(`(t.code ILIKE $${values.length} OR t.name ILIKE $${values.length})`); }
    if (query.active !== undefined) { values.push(query.active); where.push(`t.active = $${values.length}`); }
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.label_templates t WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${SELECT} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "t.is_default DESC, t.code")}, t.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as LabelTemplate[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  async get(id: string, client?: Pick<PoolClient, "query">): Promise<LabelTemplate> {
    const result = await (client ?? this.db.pool).query(`${SELECT} WHERE t.id = $1 AND ${notDeleted("t")}`, [id]);
    if (!result.rowCount) throw new NotFoundException("Không tìm thấy mẫu tem.");
    return result.rows[0];
  }

  async create(actor: SessionUser, input: LabelTemplateInput): Promise<LabelTemplate> {
    return this.db.transaction(async client => {
      if (input.isDefault) await this.clearDefault(client, actor.id);
      const id = newEntityId();
      const audit = insertAudit(10);
      await client.query(
        `INSERT INTO sasco.label_templates (id, code, name, description, width_mm, height_mm, layout, is_default, active, ${audit.columns})
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, ${audit.values})`,
        [id, input.code, input.name, input.description, input.widthMm, input.heightMm, JSON.stringify(input.layout), input.isDefault, input.active, actor.id],
      );
      return this.get(id, client);
    });
  }

  async update(actor: SessionUser, id: string, input: LabelTemplateInput): Promise<LabelTemplate> {
    return this.db.transaction(async client => {
      await this.lock(client, id);
      if (input.isDefault) await this.clearDefault(client, actor.id, id);
      await client.query(
        `UPDATE sasco.label_templates SET code = $2, name = $3, description = $4, width_mm = $5, height_mm = $6, layout = $7::jsonb,
           is_default = $8, active = $9, ${updateAudit(10)} WHERE id = $1`,
        [id, input.code, input.name, input.description, input.widthMm, input.heightMm, JSON.stringify(input.layout), input.isDefault, input.active, actor.id],
      );
      return this.get(id, client);
    });
  }

  /** Ngưng dùng / kích hoạt. Ngưng dùng thì mẫu không còn là mặc định. */
  async setActive(actor: SessionUser, id: string, active: boolean): Promise<LabelTemplate> {
    return this.db.transaction(async client => {
      await this.lock(client, id);
      await client.query(
        `UPDATE sasco.label_templates SET active = $2, is_default = is_default AND $2, ${updateAudit(3)} WHERE id = $1`,
        [id, active, actor.id],
      );
      return this.get(id, client);
    });
  }

  async setDefault(actor: SessionUser, id: string): Promise<LabelTemplate> {
    return this.db.transaction(async client => {
      const current = await this.lock(client, id);
      if (!current.active) throw new BadRequestException("Mẫu đã ngưng dùng không thể làm mặc định.");
      await this.clearDefault(client, actor.id, id);
      await client.query(`UPDATE sasco.label_templates SET is_default = true, ${updateAudit(2)} WHERE id = $1`, [id, actor.id]);
      return this.get(id, client);
    });
  }

  /** Xóa mềm; mẫu đã gắn cho RFID thì chỉ được ngưng dùng. */
  async remove(actor: SessionUser, id: string): Promise<void> {
    await this.db.transaction(async client => {
      await this.lock(client, id);
      const used = Number((await client.query("SELECT count(*) FROM sasco.rfid_tags WHERE label_template_id = $1", [id])).rows[0].count);
      if (used > 0) throw new ConflictException(`Mẫu tem đang gắn cho ${used} RFID, chỉ có thể ngưng dùng.`);
      await client.query(`UPDATE sasco.label_templates SET is_default = false, ${softDelete(2)} WHERE id = $1`, [id, actor.id]);
    });
  }

  /**
   * Dùng cho module RFID: trả về id mẫu tem hợp lệ để gắn.
   * Truyền `undefined` → lấy mẫu mặc định (có thể không có → `null`); truyền id → phải tồn tại và đang hoạt động.
   */
  async usableId(client: Pick<PoolClient, "query">, id: string | null | undefined): Promise<string | null> {
    if (id === null) return null;
    if (id === undefined) {
      const found = await client.query(`SELECT id FROM sasco.label_templates WHERE is_default AND active AND ${notDeleted()} LIMIT 1`);
      return found.rows[0]?.id ?? null;
    }
    const found = await client.query(`SELECT active FROM sasco.label_templates WHERE id = $1 AND ${notDeleted()}`, [id]);
    if (!found.rowCount) throw new NotFoundException("Không tìm thấy mẫu tem.");
    if (!found.rows[0].active) throw new BadRequestException("Mẫu tem đã ngưng dùng.");
    return id;
  }

  private async lock(client: PoolClient, id: string): Promise<LabelTemplate> {
    const result = await client.query(
      `SELECT id, active, is_default AS "isDefault" FROM sasco.label_templates WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
    if (!result.rowCount) throw new NotFoundException("Không tìm thấy mẫu tem.");
    return result.rows[0];
  }

  private async clearDefault(client: PoolClient, actorId: string, exceptId?: string) {
    await client.query(
      `UPDATE sasco.label_templates SET is_default = false, ${updateAudit(1)} WHERE is_default AND ${notDeleted()} AND ($2::uuid IS NULL OR id <> $2)`,
      [actorId, exceptId ?? null],
    );
  }
}
