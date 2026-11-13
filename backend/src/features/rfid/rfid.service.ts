import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId, updateAudit } from "../../common/entities";
import { listAssignedWarehouses } from "../../common/warehouses";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { LabelTemplatesService } from "../label-templates/label-templates.service";
import { SkusService } from "../skus/skus.service";
import { AssignLabelInput, ChangeStatusInput, GenerateRfidInput, RfidListQuery } from "./dto/rfid.dto";
import { RFID_TRANSITIONS, RfidStatus, RfidStatusValue, RfidTagView } from "./entities/rfid-tag.entity";

const STATUS_LABEL: Record<RfidStatusValue, string> = {
  created: "Mới tạo", in_stock: "Trong kho", sold: "Đã bán", lost: "Thất lạc", void: "Ngưng sử dụng",
};

const SELECT = `SELECT t.id, t.epc, t.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName", pr.name AS "productName", pr.unit, t.status, t.warehouse_id AS "warehouseId", w.name AS "warehouseName",
  t.receipt_line_id AS "receiptLineId", t.label_template_id AS "labelTemplateId", lt.name AS "labelTemplateName",
  t.stocked_at AS "stockedAt", t.void_reason AS "voidReason", ${auditColumns("t")}
  FROM sasco.rfid_tags t
  LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
  LEFT JOIN sasco.skus k ON k.id = t.sku_id
  LEFT JOIN sasco.products pr ON pr.id = k.product_id
  LEFT JOIN sasco.label_templates lt ON lt.id = t.label_template_id`;

/** Cột client được phép sắp xếp → biểu thức SQL. */
const SORTABLE = {
  epc: "t.epc", skuCode: "k.code", skuName: "k.name", status: "t.status", warehouseName: "w.name", labelTemplateName: "lt.name",
  stockedAt: "t.stocked_at", createdAt: "t.created_at", updatedAt: "t.updated_at",
};

/** RFID chưa vào kho (không có kho) ai có quyền xem cũng thấy; RFID trong kho chỉ thấy ở kho được gán. */
const visible = (param: number) => `(t.warehouse_id IS NULL OR t.warehouse_id = ANY($${param}::uuid[]))`;

/** EPC ngẫu nhiên 96 bit (24 ký tự hex in hoa). Trùng (xác suất cực nhỏ) được bắt bởi UNIQUE và tạo lại. */
const newEpc = () => randomBytes(12).toString("hex").toUpperCase();
const MAX_GENERATE_ROUNDS = 5;
/** Số RFID chèn mỗi câu lệnh */
const INSERT_CHUNK = 5000;

@Injectable()
export class RfidService {
  constructor(private readonly db: DatabaseService, private readonly labels: LabelTemplatesService, private readonly skus: SkusService) {}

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

  /** SKU đang hoạt động khớp từ khóa, cho ô chọn SKU khi tạo / lọc RFID. */
  skuOptions(q: string | undefined) { return this.skus.options(q); }

  myWarehouses(actor: SessionUser) { return listAssignedWarehouses(this.db.pool, actor); }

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
      await this.skus.assertUsable(client, [input.skuId]);
      const labelTemplateId = await this.labels.usableId(client, input.labelTemplateId);
      const items = await this.insertTags(client, { skuId: input.skuId, quantity: input.quantity, status: RfidStatus.Created, labelTemplateId, actorId: actor.id });
      return { skuId: input.skuId, quantity: items.length, labelTemplateId, items };
    });
  }

  /**
   * Khi hoàn tất phiếu nhập: tạo mỗi đơn vị nhập một RFID `in_stock` tại kho nhận, gắn với dòng phiếu và mẫu tem mặc định.
   * Gọi trong giao dịch của phiếu nhập.
   */
  async createForReceiptLine(client: PoolClient, actor: SessionUser, line: { id: string; skuId: string; quantity: number }, warehouseId: string): Promise<number> {
    const labelTemplateId = await this.labels.usableId(client, undefined);
    const items = await this.insertTags(client, {
      skuId: line.skuId, quantity: line.quantity, status: RfidStatus.InStock, warehouseId, receiptLineId: line.id, labelTemplateId, actorId: actor.id,
    });
    return items.length;
  }

  /** Chèn `quantity` RFID với EPC ngẫu nhiên không trùng (chia lô; trùng EPC được bỏ qua và sinh bù). */
  private async insertTags(client: Pick<PoolClient, "query">, o: {
    skuId: string; quantity: number; status: RfidStatusValue; labelTemplateId: string | null; actorId: string;
    warehouseId?: string; receiptLineId?: string;
  }): Promise<{ id: string; epc: string }[]> {
    const items: { id: string; epc: string }[] = [];
    let failedRounds = 0;
    while (items.length < o.quantity && failedRounds < MAX_GENERATE_ROUNDS) {
      const epcs = Array.from({ length: Math.min(INSERT_CHUNK, o.quantity - items.length) }, newEpc);
      const inserted = await client.query(
        `INSERT INTO sasco.rfid_tags (id, epc, sku_id, status, warehouse_id, receipt_line_id, label_template_id, stocked_at, created_by, updated_by)
         SELECT u.id, u.epc, $3::uuid, $4::varchar, $5::uuid, $6::uuid, $7::uuid, CASE WHEN $4::varchar = $9 THEN now() END, $8::uuid, $8::uuid
         FROM unnest($1::uuid[], $2::varchar[]) AS u(id, epc)
         ON CONFLICT (epc) DO NOTHING RETURNING id, epc`,
        [epcs.map(newEntityId), epcs, o.skuId, o.status, o.warehouseId ?? null, o.receiptLineId ?? null, o.labelTemplateId, o.actorId, RfidStatus.InStock],
      );
      items.push(...inserted.rows);
      failedRounds = inserted.rowCount === epcs.length ? 0 : failedRounds + 1;
    }
    if (items.length < o.quantity) throw new ConflictException("Không sinh đủ mã RFID không trùng. Vui lòng thử lại.");
    return items;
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
