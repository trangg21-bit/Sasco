import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId, notDeleted, updateAudit } from "../../common/entities";
import { listAssignedWarehouses } from "../../common/warehouses";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { LabelTemplatesService } from "../label-templates/label-templates.service";
import { SkusService } from "../skus/skus.service";
import { SkuOption } from "../skus/entities/sku.entity";
import { AssignLabelInput, ChangeStatusInput, GenerateRfidInput, RfidListQuery, UpdateRfidInput } from "./dto/rfid.dto";
import { RFID_TRANSITIONS, RfidStatus, RfidStatusValue, RfidTagView } from "./entities/rfid-tag.entity";

const STATUS_LABEL: Record<RfidStatusValue, string> = {
  created: "Mới tạo", in_stock: "Trong kho", sold: "Đã bán", lost: "Thất lạc", void: "Ngưng sử dụng",
};

const SELECT = `SELECT t.id, t.epc, t.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName", pr.name AS "productName", pr.unit, t.status, t.warehouse_id AS "warehouseId", w.name AS "warehouseName",
  itl.area_id AS "areaId", wa.name AS "areaName", wa.code AS "areaCode",
  t.receipt_line_id AS "receiptLineId", t.label_template_id AS "labelTemplateId", lt.name AS "labelTemplateName",
  t.stocked_at AS "stockedAt", t.void_reason AS "voidReason", ${auditColumns("t")}
  FROM sasco.rfid_tags t
  LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
  LEFT JOIN sasco.inventory_tag_locations itl ON itl.tag_id = t.id AND itl.warehouse_id = t.warehouse_id
  LEFT JOIN sasco.warehouse_areas wa ON wa.id = itl.area_id
  LEFT JOIN sasco.skus k ON k.id = t.sku_id
  LEFT JOIN sasco.products pr ON pr.id = k.product_id
  LEFT JOIN sasco.label_templates lt ON lt.id = t.label_template_id`;

/** Cột client được phép sắp xếp → biểu thức SQL. */
const SORTABLE = {
  epc: "t.epc", skuCode: "k.code", skuName: "k.name", status: "t.status", warehouseName: "w.name", areaName: "wa.name", labelTemplateName: "lt.name",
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

  /** SKU đang hoạt động khớp từ khóa, cho ô chọn SKU khi tạo / lọc RFID. Có thể lọc chỉ lấy SKU chưa gán RFID (`unassigned`). */
  async skuOptions(q: string | undefined, unassigned?: boolean): Promise<SkuOption[]> {
    if (unassigned) {
      return (await this.db.pool.query(
        `SELECT s.id, s.code, s.name FROM sasco.skus s
         WHERE s.active AND ${notDeleted("s")}
           AND NOT EXISTS (SELECT 1 FROM sasco.rfid_tags t WHERE t.sku_id = s.id AND t.status != $2)
           AND ($1::text IS NULL OR s.code ILIKE $1 OR s.name ILIKE $1)
         ORDER BY s.code LIMIT 50`,
        [q ? likeContains(q) : null, RfidStatus.Void],
      )).rows;
    }
    return this.skus.options(q);
  }

  myWarehouses(actor: SessionUser) { return listAssignedWarehouses(this.db.pool, actor); }

  async myAreas(actor: SessionUser): Promise<{ id: string; warehouseId: string; code: string; name: string }[]> {
    const hasAreas = (await this.db.pool.query("SELECT to_regclass('sasco.warehouse_areas') IS NOT NULL AS present")).rows[0].present;
    if (!hasAreas) return [];
    return (await this.db.pool.query(
      "SELECT id, warehouse_id AS \"warehouseId\", code, name FROM sasco.warehouse_areas WHERE warehouse_id = ANY($1::uuid[]) AND active ORDER BY code",
      [actor.warehouseIds],
    )).rows;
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

  /**
   * Quét và kiểm tra hàng theo mã EPC/Barcode:
   * Kiểm tra thông tin sản phẩm, trạng thái thẻ (in_stock, sold, lost, created, void),
   * và số lượng hàng tồn kho thực tế.
   */
  async scan(actor: SessionUser, input: { epc: string; warehouseId?: string }) {
    const rawCode = input.epc.trim();
    // 1. Tìm theo EPC hoặc SKU code
    const query = `${SELECT} WHERE (t.epc = $1 OR UPPER(t.epc) = UPPER($1) OR k.code = $1) LIMIT 1`;
    const res = await this.db.pool.query(query, [rawCode]);

    if (!res.rowCount) {
      return {
        found: false,
        epc: rawCode,
        status: null,
        statusLabel: "Không tìm thấy",
        inStock: false,
        stockQuantity: 0,
        product: null,
        location: null,
        stockedAt: null,
        scannedAt: new Date(),
        message: "Mã RFID/Barcode chưa được đăng ký trong hệ thống SASCO.",
      };
    }

    const tag: RfidTagView = res.rows[0];
    const targetWarehouseId = input.warehouseId || tag.warehouseId;

    // 2. Lấy số lượng tồn kho của SKU này
    let stockQuantity = 0;
    if (targetWarehouseId) {
      const balanceRes = await this.db.pool.query(
        `SELECT COALESCE(quantity, 0) AS quantity FROM sasco.inventory_balances WHERE warehouse_id = $1 AND sku_id = $2`,
        [targetWarehouseId, tag.skuId],
      );
      if (balanceRes.rowCount) {
        stockQuantity = Number(balanceRes.rows[0].quantity) || 0;
      }
    } else {
      const balanceRes = await this.db.pool.query(
        `SELECT COALESCE(SUM(quantity), 0) AS quantity FROM sasco.inventory_balances WHERE sku_id = $1`,
        [tag.skuId],
      );
      if (balanceRes.rowCount) {
        stockQuantity = Number(balanceRes.rows[0].quantity) || 0;
      }
    }

    const inStock = tag.status === RfidStatus.InStock && stockQuantity > 0;
    const statusLabel = STATUS_LABEL[tag.status as RfidStatusValue] || tag.status;

    return {
      found: true,
      epc: tag.epc,
      status: tag.status,
      statusLabel,
      inStock,
      stockQuantity,
      product: {
        skuId: tag.skuId,
        skuCode: tag.skuCode,
        skuName: tag.skuName,
        productName: tag.productName,
        unit: tag.unit,
      },
      location: {
        warehouseId: tag.warehouseId,
        warehouseName: tag.warehouseName,
        areaId: tag.areaId,
        areaName: tag.areaName,
        areaCode: tag.areaCode,
      },
      stockedAt: tag.stockedAt,
      scannedAt: new Date(),
      message: inStock
        ? `Sản phẩm "${tag.productName || tag.skuName}" đang có sẵn trong kho (${stockQuantity} ${tag.unit || 'đơn vị'}).`
        : `Sản phẩm "${tag.productName || tag.skuName}" hiện trạng thái: ${statusLabel} (Tồn kho: ${stockQuantity}).`,
    };
  }

  /** Mỗi đơn vị hàng có một EPC duy nhất; một SKU có nhiều EPC. */
  async generate(actor: SessionUser, input: GenerateRfidInput): Promise<{ skuId: string; quantity: number; labelTemplateId: string | null; items: { id: string; epc: string }[] }> {
    return this.db.transaction(async client => {
      await this.skus.assertUsable(client, [input.skuId]);
      const labelTemplateId = await this.labels.usableId(client, input.labelTemplateId);

      const targetEpc = (input.epc ?? input.epcs?.[0])?.trim().toUpperCase();
      if (!targetEpc && !input.quantity) {
        throw new BadRequestException("Vui lòng nhập mã RFID.");
      }

      let items: { id: string; epc: string }[];
      if (targetEpc) {
        // 1. Kiểm tra mã RFID này đã tồn tại trong hệ thống chưa (kể cả void)
        const existingEpcRes = await client.query(
          `SELECT t.id, t.epc, t.sku_id, t.status, s.code AS sku_code, s.name AS sku_name
           FROM sasco.rfid_tags t
           JOIN sasco.skus s ON s.id = t.sku_id
           WHERE t.epc = $1`,
          [targetEpc],
        );
        const existingTagWithEpc = existingEpcRes.rows[0];

        // 2. Kiểm tra sản phẩm (SKU) này đã có mã RFID nào chưa (Quy tắc: 1 sản phẩm chỉ gán 1 rfid)
        const existingSkuRes = await client.query(
          `SELECT t.id, t.epc, t.sku_id, t.status, s.code AS sku_code, s.name AS sku_name
           FROM sasco.rfid_tags t
           JOIN sasco.skus s ON s.id = t.sku_id
           WHERE t.sku_id = $1 AND t.status <> 'void'
           ORDER BY t.created_at DESC LIMIT 1`,
          [input.skuId],
        );
        const existingTagForSku = existingSkuRes.rows[0];

        // Trường hợp 1: Thẻ này đã được gán cho chính sản phẩm này
        if (existingTagForSku && existingTagForSku.epc === targetEpc) {
          return {
            skuId: input.skuId,
            quantity: 1,
            labelTemplateId,
            items: [{ id: existingTagForSku.id, epc: targetEpc }],
          };
        }

        // Trường hợp 2: Sản phẩm này đã có mã RFID khác đang hoạt động
        if (existingTagForSku && existingTagForSku.epc !== targetEpc) {
          if (!input.override) {
            throw new ConflictException(
              `Sản phẩm "${existingTagForSku.sku_name}" (${existingTagForSku.sku_code}) đã được gán mã RFID "${existingTagForSku.epc}". Bạn có muốn đổi sang mã RFID mới không?`,
            );
          }
          // Khi người dùng đồng ý đổi: vô hiệu hóa thẻ cũ của sản phẩm này
          await client.query(
            `UPDATE sasco.rfid_tags
             SET status = 'void', void_reason = $1, updated_at = now(), updated_by = $2
             WHERE id = $3`,
            [`Đổi sang mã RFID mới: ${targetEpc}`, actor.id, existingTagForSku.id],
          );
        }

        // Trường hợp 3: Mã RFID này đã được gán cho sản phẩm khác
        if (existingTagWithEpc && existingTagWithEpc.sku_id !== input.skuId) {
          if (existingTagWithEpc.status !== RfidStatus.Void) {
            if (!input.override) {
              throw new ConflictException(
                `Mã RFID "${targetEpc}" đã được gán cho sản phẩm "${existingTagWithEpc.sku_name}" (${existingTagWithEpc.sku_code}). Bạn có muốn chuyển mã RFID này sang sản phẩm hiện tại không?`,
              );
            }
          }
          // Khi người dùng đồng ý đổi (hoặc thẻ cũ trước đó là void): Cập nhật gán thẻ cho SKU mới
          await client.query(
            `UPDATE sasco.rfid_tags
             SET sku_id = $1, status = 'created', void_reason = NULL, label_template_id = COALESCE($2, label_template_id), updated_at = now(), updated_by = $3
             WHERE id = $4`,
            [input.skuId, labelTemplateId, actor.id, existingTagWithEpc.id],
          );
          return {
            skuId: input.skuId,
            quantity: 1,
            labelTemplateId,
            items: [{ id: existingTagWithEpc.id, epc: targetEpc }],
          };
        }

        // Trường hợp 4: Mã RFID này đã tồn tại nhưng cho chính SKU này và đang void -> Tái kích hoạt
        if (existingTagWithEpc && existingTagWithEpc.sku_id === input.skuId) {
          await client.query(
            `UPDATE sasco.rfid_tags
             SET status = 'created', void_reason = NULL, label_template_id = COALESCE($2, label_template_id), updated_at = now(), updated_by = $3
             WHERE id = $4`,
            [input.skuId, labelTemplateId, actor.id, existingTagWithEpc.id],
          );
          return {
            skuId: input.skuId,
            quantity: 1,
            labelTemplateId,
            items: [{ id: existingTagWithEpc.id, epc: targetEpc }],
          };
        }

        // Trường hợp 5: Thẻ hoàn toàn mới -> chèn mới
        items = await this.insertCustomTags(client, {
          skuId: input.skuId,
          epcs: input.epcs?.length ? input.epcs.map(e => e.trim().toUpperCase()) : [targetEpc],
          status: RfidStatus.Created,
          labelTemplateId,
          actorId: actor.id,
        });
      } else {
        items = await this.insertTags(client, { skuId: input.skuId, quantity: input.quantity ?? 1, status: RfidStatus.Created, labelTemplateId, actorId: actor.id });
      }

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

  /**
   * Vô hiệu (void) toàn bộ RFID sinh ra từ một phiếu nhập khi phiếu đã hoàn tất bị hủy. Mọi thẻ phải còn "Trong kho" tại kho của phiếu;
   * nếu có thẻ đã bán / thất lạc / ngưng dùng / chuyển kho thì báo 409 (hàng đã rời kho, không đảo được). Thẻ không bị xóa, chỉ chuyển sang `void`.
   * Trả các thẻ đã vô hiệu kèm dòng phiếu và khu vực gần nhất để ghi liên kết biến động tồn.
   */
  async voidForReceipt(client: PoolClient, actor: SessionUser, receiptId: string, warehouseId: string, reason: string) {
    const tags = (await client.query(
      `SELECT t.id, t.status, t.warehouse_id AS "warehouseId", t.receipt_line_id AS "receiptLineId", l.area_id AS "areaId"
       FROM sasco.rfid_tags t
       JOIN sasco.receipt_lines rl ON rl.id = t.receipt_line_id
       LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id = t.id
       WHERE rl.receipt_id = $1 ORDER BY t.id FOR UPDATE OF t`, [receiptId],
    )).rows as { id: string; status: RfidStatusValue; warehouseId: string | null; receiptLineId: string; areaId: string | null }[];
    const moved = tags.filter(t => t.status !== RfidStatus.InStock || t.warehouseId !== warehouseId).length;
    if (moved > 0) {
      throw new ConflictException(`${moved.toLocaleString("vi-VN")} thẻ RFID của phiếu đã bán, thất lạc, ngưng sử dụng hoặc chuyển kho nên không thể hủy phiếu đã hoàn tất.`);
    }
    if (tags.length > 0) {
      await client.query(
        `UPDATE sasco.rfid_tags SET status = $2, warehouse_id = NULL, void_reason = $3, ${updateAudit(4)} WHERE id = ANY($1::uuid[])`,
        [tags.map(t => t.id), RfidStatus.Void, reason, actor.id]);
    }
    return tags;
  }

  /**
   * Chèn thẻ hàng loạt theo khối (chunk) để không vượt giới hạn tham số PostgreSQL khi số lượng lớn (ví dụ 10.000).
   * Lặp tối đa MAX_GENERATE_ROUNDS để bù mã trùng (xác suất cực nhỏ).
   */
  private async insertTags(
    client: PoolClient,
    opts: { skuId: string; quantity: number; status: RfidStatusValue; warehouseId?: string; receiptLineId?: string; labelTemplateId: string | null; actorId: string },
  ): Promise<{ id: string; epc: string }[]> {
    const items: { id: string; epc: string }[] = [];
    const stockedAt = opts.status === RfidStatus.InStock ? "now()" : "NULL";
    for (let round = 0; items.length < opts.quantity && round < MAX_GENERATE_ROUNDS; round++) {
      let remaining = opts.quantity - items.length;
      while (remaining > 0) {
        const chunkSize = Math.min(remaining, INSERT_CHUNK);
        remaining -= chunkSize;
        const epcs = Array.from({ length: chunkSize }, newEpc);
        const ids = epcs.map(newEntityId);
        const audit = insertAudit(8);
        const inserted = await client.query(
          `INSERT INTO sasco.rfid_tags (id, epc, sku_id, status, warehouse_id, receipt_line_id, label_template_id, stocked_at, ${audit.columns})
           SELECT u.id, u.epc, $3, $4, $5, $6, $7, ${stockedAt}, ${audit.values} FROM unnest($1::uuid[], $2::varchar[]) AS u(id, epc)
           ON CONFLICT (epc) DO NOTHING RETURNING id, epc`,
          [ids, epcs, opts.skuId, opts.status, opts.warehouseId ?? null, opts.receiptLineId ?? null, opts.labelTemplateId, opts.actorId],
        );
        items.push(...inserted.rows);
      }
    }
    if (items.length < opts.quantity) throw new ConflictException("Không sinh đủ mã RFID không trùng. Vui lòng thử lại.");
    return items;
  }

  /** Chèn danh sách thẻ RFID cụ thể theo khối chunk. */
  private async insertCustomTags(
    client: PoolClient,
    opts: { skuId: string; epcs: string[]; status: RfidStatusValue; warehouseId?: string; receiptLineId?: string; labelTemplateId: string | null; actorId: string },
  ): Promise<{ id: string; epc: string }[]> {
    const items: { id: string; epc: string }[] = [];
    const stockedAt = opts.status === RfidStatus.InStock ? "now()" : "NULL";
    for (let i = 0; i < opts.epcs.length; i += INSERT_CHUNK) {
      const chunk = opts.epcs.slice(i, i + INSERT_CHUNK);
      const ids = chunk.map(newEntityId);
      const audit = insertAudit(8);
      const inserted = await client.query(
        `INSERT INTO sasco.rfid_tags (id, epc, sku_id, status, warehouse_id, receipt_line_id, label_template_id, stocked_at, ${audit.columns})
         SELECT u.id, u.epc, $3, $4, $5, $6, $7, ${stockedAt}, ${audit.values} FROM unnest($1::uuid[], $2::varchar[]) AS u(id, epc)
         ON CONFLICT (epc) DO NOTHING RETURNING id, epc`,
        [ids, chunk, opts.skuId, opts.status, opts.warehouseId ?? null, opts.receiptLineId ?? null, opts.labelTemplateId, opts.actorId],
      );
      items.push(...inserted.rows);
    }
    if (items.length !== opts.epcs.length) throw new ConflictException("Một hoặc nhiều EPC đã tồn tại. Chưa tạo thẻ nào trong yêu cầu này.");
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

  async update(actor: SessionUser, id: string, input: UpdateRfidInput): Promise<RfidTagView> {
    return this.db.transaction(async client => {
      const current = await client.query(
        `SELECT id, epc, sku_id AS "skuId", status, warehouse_id AS "warehouseId", label_template_id AS "labelTemplateId", void_reason AS "voidReason"
         FROM sasco.rfid_tags WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!current.rowCount) throw new NotFoundException("Không tìm thấy RFID.");
      const row = current.rows[0];

      let targetEpc = row.epc;
      if (input.epc !== undefined && input.epc !== null) {
        const cleanEpc = input.epc.trim().toUpperCase();
        if (cleanEpc !== row.epc) {
          const dup = await client.query("SELECT id FROM sasco.rfid_tags WHERE epc = $1 AND id <> $2", [cleanEpc, id]);
          if (dup.rowCount) throw new ConflictException(`Mã RFID "${cleanEpc}" đã tồn tại trong hệ thống.`);
          targetEpc = cleanEpc;
        }
      }

      let targetSkuId = row.skuId;
      if (input.skuId !== undefined && input.skuId !== null) {
        await this.skus.assertUsable(client, [input.skuId]);
        targetSkuId = input.skuId;
      }

      let targetLabelTemplateId = row.labelTemplateId;
      if (input.labelTemplateId !== undefined) {
        targetLabelTemplateId = input.labelTemplateId === null ? null : await this.labels.usableId(client, input.labelTemplateId);
      }

      let targetStatus = row.status;
      let targetWarehouseId = row.warehouseId;
      let targetVoidReason = row.voidReason;

      if (input.status !== undefined && input.status !== null) {
        targetStatus = input.status;
        if (input.status === RfidStatus.InStock) {
          if (input.warehouseId !== undefined && input.warehouseId !== null) {
            targetWarehouseId = input.warehouseId;
          }
          targetVoidReason = null;
        } else if (input.status === RfidStatus.Void) {
          targetWarehouseId = null;
          if (input.voidReason !== undefined) {
            targetVoidReason = input.voidReason;
          }
        } else {
          targetWarehouseId = null;
          targetVoidReason = null;
        }
      }

      await client.query(
        `UPDATE sasco.rfid_tags
         SET epc = $2, sku_id = $3, label_template_id = $4, status = $5, warehouse_id = $6, void_reason = $7, ${updateAudit(8)}
         WHERE id = $1`,
        [id, targetEpc, targetSkuId, targetLabelTemplateId, targetStatus, targetWarehouseId, targetVoidReason, actor.id],
      );

      return this.get(actor, id, client);
    });
  }

  async delete(actor: SessionUser, id: string): Promise<{ success: boolean; id: string }> {
    return this.db.transaction(async client => {
      const current = await client.query("SELECT id FROM sasco.rfid_tags WHERE id = $1 FOR UPDATE", [id]);
      if (!current.rowCount) throw new NotFoundException("Không tìm thấy RFID.");

      await client.query("DELETE FROM sasco.inventory_tag_locations WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.rfid_gate_alerts WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.sales_order_line_tags WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.label_print_items WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.receipt_tag_reads WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.inventory_movement_tag_links WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.inventory_audit_scan_reads WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.inventory_audit_discrepancies WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.inventory_audit_movement_tags WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.inventory_audit_tags WHERE tag_id = $1", [id]);
      await client.query("DELETE FROM sasco.rfid_tags WHERE id = $1", [id]);

      return { success: true, id };
    });
  }

  async deleteBatch(actor: SessionUser, ids: string[]): Promise<{ deleted: number }> {
    if (!ids.length) return { deleted: 0 };
    return this.db.transaction(async client => {
      await client.query("DELETE FROM sasco.inventory_tag_locations WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.rfid_gate_alerts WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.sales_order_line_tags WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.label_print_items WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.receipt_tag_reads WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.inventory_movement_tag_links WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.inventory_audit_scan_reads WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.inventory_audit_discrepancies WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.inventory_audit_movement_tags WHERE tag_id = ANY($1::uuid[])", [ids]);
      await client.query("DELETE FROM sasco.inventory_audit_tags WHERE tag_id = ANY($1::uuid[])", [ids]);
      const res = await client.query("DELETE FROM sasco.rfid_tags WHERE id = ANY($1::uuid[])", [ids]);

      return { deleted: res.rowCount ?? 0 };
    });
  }
}
