import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId, updateAudit } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { LabelTemplatesService } from "../label-templates/label-templates.service";
import { AssignLabelInput, ChangeStatusInput, GenerateRfidInput, RfidListQuery } from "./dto/rfid.dto";
import { RFID_TRANSITIONS, RfidStatus, RfidStatusValue, RfidTagView } from "./entities/rfid-tag.entity";

const STATUS_LABEL: Record<RfidStatusValue, string> = {
  created: "Mới tạo", in_stock: "Trong kho", sold: "Đã bán", lost: "Thất lạc", void: "Ngưng sử dụng",
};

const SELECT = `SELECT t.id, t.epc, t.sku_id AS "skuId", t.status, t.warehouse_id AS "warehouseId", w.name AS "warehouseName",
  t.receipt_line_id AS "receiptLineId", t.label_template_id AS "labelTemplateId", lt.name AS "labelTemplateName",
  t.stocked_at AS "stockedAt", t.void_reason AS "voidReason", ${auditColumns("t")}
  FROM sasco.rfid_tags t
  LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
  LEFT JOIN sasco.label_templates lt ON lt.id = t.label_template_id`;

/** Cột client được phép sắp xếp → biểu thức SQL. */
const SORTABLE = {
  epc: "t.epc", skuId: "t.sku_id", status: "t.status", warehouseName: "w.name", labelTemplateName: "lt.name",
  stockedAt: "t.stocked_at", createdAt: "t.created_at", updatedAt: "t.updated_at",
};

/** RFID chưa vào kho (không có kho) ai có quyền xem cũng thấy; RFID trong kho chỉ thấy ở kho được gán. */
const visible = (param: number) => `(t.warehouse_id IS NULL OR t.warehouse_id = ANY($${param}::uuid[]))`;

/** EPC ngẫu nhiên 96 bit (24 ký tự hex in hoa). Trùng (xác suất cực nhỏ) được bắt bởi UNIQUE và tạo lại. */
const newEpc = () => randomBytes(12).toString("hex").toUpperCase();
const MAX_GENERATE_ROUNDS = 5;

@Injectable()
export class RfidService {
  constructor(private readonly db: DatabaseService, private readonly labels: LabelTemplatesService) {}

  async list(actor: SessionUser, query: RfidListQuery): Promise<Page<RfidTagView>> {
    const values: unknown[] = [actor.warehouseIds];
    const where = [visible(1)];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replace("?", `$${values.length}`)); };
    if (query.q) add("t.epc ILIKE ?", likeContains(query.q));
    if (query.skuId) add("t.sku_id = ?", query.skuId);
    if (query.status) add("t.status = ?", query.status);
    if (query.warehouseId) add("t.warehouse_id = ?", query.warehouseId);
    if (query.labelTemplateId) add("t.label_template_id = ?", query.labelTemplateId);
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.rfid_tags t WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${SELECT} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "t.created_at DESC")}, t.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as RfidTagView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  async myWarehouses(actor: SessionUser): Promise<{ id: string; code: string; name: string }[]> {
    return (await this.db.pool.query(
      "SELECT id, code, name FROM sasco.warehouses WHERE id = ANY($1::uuid[]) AND active ORDER BY code", [actor.warehouseIds])).rows;
  }

  async get(actor: SessionUser, id: string, client?: Pick<PoolClient, "query">): Promise<RfidTagView> {
    const result = await (client ?? this.db.pool).query(`${SELECT} WHERE t.id = $2 AND ${visible(1)}`, [actor.warehouseIds, id]);
    if (!result.rowCount) throw new NotFoundException("Không tìm thấy RFID.");
    return result.rows[0];
  }

  /** Tra cứu theo mã EPC (nhiều mã một lần). Mã không có hoặc ở kho người dùng không được gán nằm trong `notFound`. */
  async lookup(actor: SessionUser, epcs: string[]): Promise<{ items: RfidTagView[]; notFound: string[] }> {
    const rows = (await this.db.pool.query(`${SELECT} WHERE t.epc = ANY($2::varchar[]) AND ${visible(1)}`, [actor.warehouseIds, epcs])).rows as RfidTagView[];
    const found = new Set(rows.map(r => r.epc));
    return { items: epcs.map(e => rows.find(r => r.epc === e)).filter((r): r is RfidTagView => !!r), notFound: epcs.filter(e => !found.has(e)) };
  }

  /** Tạo hàng loạt RFID `created` cho SKU. Chưa kiểm tra SKU tồn tại vì bảng SKU chưa có trong database. */
  async generate(actor: SessionUser, input: GenerateRfidInput): Promise<{ skuId: string; quantity: number; labelTemplateId: string | null; items: { id: string; epc: string }[] }> {
    return this.db.transaction(async client => {
      const labelTemplateId = await this.labels.usableId(client, input.labelTemplateId);
      const items: { id: string; epc: string }[] = [];
      for (let round = 0; items.length < input.quantity && round < MAX_GENERATE_ROUNDS; round++) {
        const need = input.quantity - items.length;
        const epcs = Array.from({ length: need }, newEpc);
        const ids = epcs.map(newEntityId);
        const audit = insertAudit(5);
        const inserted = await client.query(
          `INSERT INTO sasco.rfid_tags (id, epc, sku_id, status, label_template_id, ${audit.columns})
           SELECT u.id, u.epc, $3, $4, $6, ${audit.values} FROM unnest($1::uuid[], $2::varchar[]) AS u(id, epc)
           ON CONFLICT (epc) DO NOTHING RETURNING id, epc`,
          [ids, epcs, input.skuId, RfidStatus.Created, actor.id, labelTemplateId],
        );
        items.push(...inserted.rows);
      }
      if (items.length < input.quantity) throw new ConflictException("Không sinh đủ mã RFID không trùng. Vui lòng thử lại.");
      return { skuId: input.skuId, quantity: items.length, labelTemplateId, items };
    });
  }

  async changeStatus(actor: SessionUser, id: string, input: ChangeStatusInput): Promise<RfidTagView> {
    return this.db.transaction(async client => {
      const current = await client.query(
        `SELECT status, warehouse_id AS "warehouseId" FROM sasco.rfid_tags WHERE id = $1 FOR UPDATE`, [id]);
      if (!current.rowCount) throw new NotFoundException("Không tìm thấy RFID.");
      const { status, warehouseId } = current.rows[0] as { status: RfidStatusValue; warehouseId: string | null };
      if (warehouseId && !actor.warehouseIds.includes(warehouseId)) throw new NotFoundException("Không tìm thấy RFID.");
      if (!RFID_TRANSITIONS[status].includes(input.status)) {
        throw new ConflictException(`Không thể chuyển RFID từ "${STATUS_LABEL[status]}" sang "${STATUS_LABEL[input.status]}".`);
      }
      if (input.status === RfidStatus.InStock) {
        const target = input.warehouseId!;
        if (!actor.warehouseIds.includes(target)) throw new ForbiddenException("Bạn không được gán vào kho này.");
        const wh = await client.query("SELECT active FROM sasco.warehouses WHERE id = $1", [target]);
        if (!wh.rowCount) throw new NotFoundException("Không tìm thấy kho.");
        if (!wh.rows[0].active) throw new BadRequestException("Kho đã ngừng hoạt động.");
        await client.query(
          `UPDATE sasco.rfid_tags SET status = $2, warehouse_id = $3, stocked_at = now(), ${updateAudit(4)} WHERE id = $1`,
          [id, input.status, target, actor.id]);
      } else {
        await client.query(
          `UPDATE sasco.rfid_tags SET status = $2, warehouse_id = NULL, void_reason = COALESCE($3::varchar, void_reason), ${updateAudit(4)} WHERE id = $1`,
          [id, input.status, input.status === RfidStatus.Void ? input.reason ?? null : null, actor.id]);
      }
      return this.get(actor, id, client);
    });
  }

  /** Gán mẫu tem cho danh sách RFID hoặc cho mọi RFID của một SKU. RFID đã ngưng sử dụng bị bỏ qua. */
  async assignLabelTemplate(actor: SessionUser, input: AssignLabelInput): Promise<{ updated: number }> {
    return this.db.transaction(async client => {
      const templateId = input.labelTemplateId === null ? null : await this.labels.usableId(client, input.labelTemplateId);
      const target = input.rfidIds ? "t.id = ANY($4::uuid[])" : "t.sku_id = $4";
      const result = await client.query(
        `UPDATE sasco.rfid_tags t SET label_template_id = $1, ${updateAudit(2)}
         WHERE ${target} AND t.status <> $3 AND ${visible(5)}`,
        [templateId, actor.id, RfidStatus.Void, input.rfidIds ?? input.skuId, actor.warehouseIds],
      );
      return { updated: result.rowCount ?? 0 };
    });
  }
}
