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
import { AssignmentCatalogQuery, AssignLabelInput, ChangeStatusInput, GenerateRfidInput, RfidImportRow, RfidListQuery, ScanTagInput, ScanTagsInput, UpdateRfidInput } from "./dto/rfid.dto";
import { parseRfidImport } from "./rfid.excel";
import { RFID_TRANSITIONS, RfidStatus, RfidStatusValue, RfidTagView } from "./entities/rfid-tag.entity";

const STATUS_LABEL: Record<RfidStatusValue, string> = {
  created: "Mới tạo", in_stock: "Trong kho", on_shelf: "Trên kệ/Chưa bán", sold: "Đã bán", lost: "Thất lạc", void: "Ngưng sử dụng",
};

const SELECT = `SELECT t.id, t.epc, t.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName", pr.name AS "productName", pr.unit, t.status, t.warehouse_id AS "warehouseId", w.name AS "warehouseName",
  pr.product_group_id AS "productGroupId", pg.name AS "productGroupName",
  itl.area_id AS "areaId", wa.name AS "areaName", wa.code AS "areaCode",
  t.receipt_line_id AS "receiptLineId", t.label_template_id AS "labelTemplateId", lt.name AS "labelTemplateName",
  t.stocked_at AS "stockedAt", t.void_reason AS "voidReason", ${auditColumns("t")}
  FROM sasco.rfid_tags t
  LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
  LEFT JOIN sasco.inventory_tag_locations itl ON itl.tag_id = t.id AND itl.warehouse_id = t.warehouse_id
  LEFT JOIN sasco.warehouse_areas wa ON wa.id = itl.area_id
  LEFT JOIN sasco.skus k ON k.id = t.sku_id
  LEFT JOIN sasco.products pr ON pr.id = k.product_id
  LEFT JOIN sasco.product_groups pg ON pg.id = pr.product_group_id
  LEFT JOIN sasco.label_templates lt ON lt.id = t.label_template_id`;

/** Cột client được phép sắp xếp → biểu thức SQL. */
const SORTABLE = {
  epc: "t.epc", skuCode: "k.code", skuName: "k.name", status: "t.status", warehouseName: "w.name", areaName: "wa.name", labelTemplateName: "lt.name",
  stockedAt: "t.stocked_at", createdAt: "t.created_at", updatedAt: "t.updated_at",
};

/** Kho gắn trực tiếp hoặc kho cuối cùng của thẻ (từ vị trí gần nhất / phiếu nhập). */
const OWNER_JOINS = `
  LEFT JOIN sasco.inventory_tag_locations itl_owner ON itl_owner.tag_id = t.id
  LEFT JOIN sasco.receipt_lines rl_owner ON rl_owner.id = t.receipt_line_id
  LEFT JOIN sasco.receipts rec_owner ON rec_owner.id = rl_owner.receipt_id`;
const OWNER_WAREHOUSE = `COALESCE(t.warehouse_id, itl_owner.warehouse_id, rec_owner.warehouse_id)`;
const OWNER_WAREHOUSE_SUBQUERY = `COALESCE(
  t.warehouse_id,
  (SELECT itl_w.warehouse_id FROM sasco.inventory_tag_locations itl_w WHERE itl_w.tag_id = t.id),
  (SELECT rec.warehouse_id FROM sasco.receipt_lines rl JOIN sasco.receipts rec ON rec.id = rl.receipt_id WHERE rl.id = t.receipt_line_id)
)`;

/** Thẻ "Mới tạo" chưa gắn kho nào ai có quyền xem cũng thấy; mọi thẻ đã gắn/phát sinh kho chỉ thấy ở kho được gán. */
const visible = (param: number) =>
  `((t.status = '${RfidStatus.Created}' AND ${OWNER_WAREHOUSE_SUBQUERY} IS NULL) OR ${OWNER_WAREHOUSE_SUBQUERY} = ANY($${param}::uuid[]))`;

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
    const where = [`((t.status = '${RfidStatus.Created}' AND ${OWNER_WAREHOUSE} IS NULL) OR ${OWNER_WAREHOUSE} = ANY($1::uuid[]))`];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replaceAll("?", `$${values.length}`)); };
    if (query.q) add("t.epc ILIKE ?", likeContains(query.q));
    if (query.skuId) add("t.sku_id = ?", query.skuId);
    if (query.status) add("t.status = ?", query.status);
    // Thẻ thuộc kho đang chọn (kể cả đã bán/thất lạc/vô hiệu tại kho đó) hoặc thẻ Mới tạo chưa gán kho nào.
    if (query.warehouseId) {
      add(`(${OWNER_WAREHOUSE} = ? OR (t.status = '${RfidStatus.Created}' AND ${OWNER_WAREHOUSE} IS NULL))`, query.warehouseId);
    }
    if (query.labelTemplateId) add("t.label_template_id = ?", query.labelTemplateId);
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.rfid_tags t ${OWNER_JOINS} WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${SELECT} ${OWNER_JOINS} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "t.created_at DESC")}, t.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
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

  async assignmentCatalog(query: AssignmentCatalogQuery, productId?: string): Promise<Page<SkuOption>> {
    const activeSku = `s.active AND ${notDeleted("s")}`;
    const activeProduct = `p.active AND ${notDeleted("p")}`;
    const from = productId
      ? `FROM sasco.skus s JOIN sasco.products p ON p.id = s.product_id
         WHERE ${activeSku} AND ${activeProduct} AND p.id = $2`
      : `FROM sasco.products p WHERE ${activeProduct}
         AND EXISTS (SELECT 1 FROM sasco.skus s WHERE s.product_id = p.id AND ${activeSku})`;
    const alias = productId ? "s" : "p";
    const filter = `${from} AND ($1::text IS NULL OR ${alias}.code ILIKE $1 OR ${alias}.name ILIKE $1)`;
    const values = [query.q ? likeContains(query.q) : null];
    if (productId) values.push(productId);
    const { rows: totals } = await this.db.pool.query(`SELECT count(*) ${filter}`, values);
    const { rows } = await this.db.pool.query<SkuOption>(
      `SELECT ${alias}.id, ${alias}.code, ${alias}.name ${filter}
       ORDER BY ${alias}.code, ${alias}.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    );
    return { items: rows, total: Number(totals[0].count), page: query.page, pageSize: query.pageSize };
  }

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
  async scan(actor: SessionUser, input: ScanTagInput) {
    if (input.warehouseId && !actor.warehouseIds.includes(input.warehouseId)) {
      throw new ForbiddenException("Bạn không được phân quyền kho này.");
    }
    const rawCode = input.epc.trim();
    const epcMatch = "UPPER(t.epc) = UPPER($1)";
    const match = input.epcOnly ? epcMatch : `(${epcMatch} OR k.code = $1)`;
    const query = `${SELECT} WHERE ${match} AND ${visible(2)}
      ORDER BY (${epcMatch}) DESC, t.epc LIMIT 1`;
    const res = await this.db.pool.query(query, [rawCode, actor.warehouseIds]);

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
        `SELECT COALESCE(SUM(quantity), 0) AS quantity FROM sasco.inventory_balances WHERE sku_id = $1 AND warehouse_id = ANY($2::uuid[])`,
        [tag.skuId, actor.warehouseIds],
      );
      if (balanceRes.rowCount) {
        stockQuantity = Number(balanceRes.rows[0].quantity) || 0;
      }
    }

    const inStock = (tag.status === RfidStatus.InStock || tag.status === RfidStatus.OnShelf) && stockQuantity > 0;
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

  /** Tra cứu EPC theo lô, gom việc đọc thẻ và số tồn để tránh một cặp truy vấn cho mỗi tem. */
  async scanBatch(actor: SessionUser, input: ScanTagsInput) {
    if (input.warehouseId && !actor.warehouseIds.includes(input.warehouseId)) {
      throw new ForbiddenException("Bạn không được phân quyền kho này.");
    }

    const epcs = [...new Set(input.epcs.map(epc => epc.trim().toUpperCase()))];
    const tags = (await this.db.pool.query<RfidTagView>(
      `${SELECT} WHERE UPPER(t.epc) = ANY($1::text[]) AND ${visible(2)} ORDER BY t.epc`,
      [epcs, actor.warehouseIds],
    )).rows;
    const tagsByEpc = new Map(tags.map(tag => [tag.epc.toUpperCase(), tag]));
    const skuIds = [...new Set(tags.map(tag => tag.skuId).filter((id): id is string => !!id))];
    const balances = skuIds.length ? (await this.db.pool.query<{ skuId: string; warehouseId: string; quantity: number }>(
      `SELECT sku_id AS "skuId", warehouse_id AS "warehouseId", COALESCE(quantity, 0) AS quantity
       FROM sasco.inventory_balances WHERE sku_id = ANY($1::uuid[]) AND warehouse_id = ANY($2::uuid[])`,
      [skuIds, actor.warehouseIds],
    )).rows : [];
    const balanceByKey = new Map(balances.map(balance => [`${balance.skuId}:${balance.warehouseId}`, Number(balance.quantity) || 0]));
    const totalBySku = new Map<string, number>();
    for (const balance of balances) totalBySku.set(balance.skuId, (totalBySku.get(balance.skuId) ?? 0) + (Number(balance.quantity) || 0));

    return { items: input.epcs.map(rawEpc => {
      const epc = rawEpc.trim().toUpperCase();
      const tag = tagsByEpc.get(epc);
      if (!tag) return {
        found: false, epc: rawEpc, status: null, statusLabel: "Không tìm thấy", inStock: false,
        stockQuantity: 0, product: null, location: null, stockedAt: null, scannedAt: new Date(),
        message: "Mã RFID/Barcode chưa được đăng ký trong hệ thống SASCO.",
      };

      const targetWarehouseId = input.warehouseId || tag.warehouseId;
      const stockQuantity = targetWarehouseId
        ? (balanceByKey.get(`${tag.skuId}:${targetWarehouseId}`) ?? 0)
        : (totalBySku.get(tag.skuId) ?? 0);
      const inStock = (tag.status === RfidStatus.InStock || tag.status === RfidStatus.OnShelf) && stockQuantity > 0;
      const statusLabel = STATUS_LABEL[tag.status as RfidStatusValue] || tag.status;
      return {
        found: true, epc: tag.epc, status: tag.status, statusLabel, inStock, stockQuantity,
        product: { skuId: tag.skuId, skuCode: tag.skuCode, skuName: tag.skuName, productName: tag.productName, unit: tag.unit },
        location: { warehouseId: tag.warehouseId, warehouseName: tag.warehouseName, areaId: tag.areaId, areaName: tag.areaName, areaCode: tag.areaCode },
        stockedAt: tag.stockedAt, scannedAt: new Date(),
        message: inStock
          ? `Sản phẩm "${tag.productName || tag.skuName}" đang có sẵn trong kho (${stockQuantity} ${tag.unit || 'đơn vị'}).`
          : `Sản phẩm "${tag.productName || tag.skuName}" hiện trạng thái: ${statusLabel} (Tồn kho: ${stockQuantity}).`,
      };
    }) };
  }

  async importCheck(actor: SessionUser, buffer: Buffer) {
    const input = await parseRfidImport(buffer);
    const checked = await this.checkImportRows(this.db.pool, actor, input.rows);
    return {
      ...checked,
      rows: checked.rows.map(({ skuId: _skuId, ...row }) => row),
      errors: [...input.errors, ...checked.errors].sort((a, b) => a.row - b.row),
      totalRows: input.totalRows,
    };
  }

  async importCommit(actor: SessionUser, input: RfidImportRow[]) {
    return this.db.transaction(async client => {
      const checked = await this.checkImportRows(client, actor, input, true);
      const firstError = checked.errors[0];
      if (firstError) throw new ConflictException(`Dòng ${firstError.row}: ${firstError.message} Kiểm tra lại file trước khi lưu.`);
      const bySku = new Map<string, string[]>();
      for (const { skuId, epc } of checked.rows) {
        const epcs = bySku.get(skuId) ?? [];
        epcs.push(epc);
        bySku.set(skuId, epcs);
      }
      for (const [skuId, epcs] of bySku) {
        await this.assignExistingEpcs(client, actor, { skuId }, epcs, null);
      }
      return { assigned: checked.rows.length, skipped: checked.skipped };
    });
  }

  private async checkImportRows(client: Pick<PoolClient, "query">, actor: SessionUser, input: RfidImportRow[], lock = false) {
    const skuCodes = [...new Set(input.map(row => row.skuCode.toLowerCase()))];
    const epcs = [...new Set(input.map(row => row.epc))];
    const skus = await client.query<{ id: string; code: string }>(
      `SELECT s.id, lower(s.code) AS code FROM sasco.skus s
       JOIN sasco.products p ON p.id = s.product_id
       WHERE lower(s.code) = ANY($1::text[]) AND s.active AND p.active
         AND ${notDeleted("s")} AND ${notDeleted("p")}
       ORDER BY s.id ${lock ? "FOR SHARE OF s, p" : ""}`, [skuCodes]);
    const tags = await client.query<{
      epc: string; sku_id: string | null; warehouse_id: string | null; status: RfidStatusValue;
      receipt_line_id: string | null; stocked_at: Date | null;
    }>(`SELECT epc, sku_id, warehouse_id, status, receipt_line_id, stocked_at
       FROM sasco.rfid_tags WHERE epc = ANY($1::varchar[])
       ORDER BY epc ${lock ? "FOR UPDATE" : ""}`, [epcs]);
    const skuByCode = new Map(skus.rows.map(sku => [sku.code, sku.id]));
    const tagByEpc = new Map(tags.rows.map(tag => [tag.epc, tag]));
    const firstRowByEpc = new Map<string, number>();
    const rows: (RfidImportRow & { skuId: string })[] = [];
    const errors: { row: number; message: string }[] = [];
    let skipped = 0;

    for (const item of input) {
      const { row, epc, skuCode } = item;
      const firstRow = firstRowByEpc.get(epc);
      if (firstRow !== undefined) {
        errors.push({ row, message: `EPC ${epc} trùng với dòng ${firstRow}.` });
        continue;
      }
      firstRowByEpc.set(epc, row);
      const skuId = skuByCode.get(skuCode.toLowerCase());
      const tag = tagByEpc.get(epc);
      if (!skuId) {
        errors.push({ row, message: `SKU ${skuCode} không tồn tại hoặc đã ngừng hoạt động.` });
      } else if (tag?.warehouse_id && !actor.warehouseIds.includes(tag.warehouse_id)) {
        errors.push({ row, message: `EPC ${epc} thuộc kho ngoài phạm vi được phép.` });
      } else if (tag?.sku_id === skuId && tag.status !== RfidStatus.Void) {
        skipped++;
      } else if (tag && (tag.sku_id || tag.status !== RfidStatus.Created || tag.receipt_line_id || tag.stocked_at)) {
        errors.push({ row, message: `EPC ${epc} đã có SKU hoặc không còn ở trạng thái có thể gán.` });
      } else {
        rows.push({ ...item, skuId });
      }
    }
    return { rows, errors, skipped };
  }

  /** Mỗi đơn vị hàng có một EPC duy nhất; một SKU có nhiều EPC. */
  async generate(actor: SessionUser, input: GenerateRfidInput): Promise<{ skuId: string | null; quantity: number; labelTemplateId: string | null; items: { id: string; epc: string }[] }> {
    return this.db.transaction(async client => {
      if (input.skuId) {
        await this.skus.assertUsable(client, [input.skuId]);
      }
      const labelTemplateId = await this.labels.usableId(client, input.labelTemplateId);

      if (input.warehouseId) {
        if (!actor.warehouseIds.includes(input.warehouseId)) throw new ForbiddenException("Bạn không được phân quyền kho này.");
        const warehouse = await client.query("SELECT 1 FROM sasco.warehouses WHERE id = $1 AND active", [input.warehouseId]);
        if (!warehouse.rowCount) throw new NotFoundException("Kho đang làm việc không còn hoạt động.");
      }

      const epcs = input.epcs ?? (input.epc ? [input.epc] : []);
      if (input.quantity && epcs.length > 0 && epcs.length !== input.quantity) {
        const diff = input.quantity - epcs.length;
        if (diff > 0) {
          throw new BadRequestException(`Thiếu ${diff} mã RFID (đã nhập ${epcs.length}/${input.quantity}).`);
        } else {
          throw new BadRequestException(`Thừa ${Math.abs(diff)} mã RFID (đã nhập ${epcs.length}/${input.quantity}).`);
        }
      }
      const items = epcs.length
        ? (input.skuId
            ? await this.assignExistingEpcs(client, actor, input, epcs, labelTemplateId)
            : await this.insertCustomTags(client, { skuId: null, epcs, status: RfidStatus.Created, warehouseId: input.warehouseId, labelTemplateId, actorId: actor.id }))
        : await this.insertTags(client, { skuId: input.skuId ?? null, quantity: input.quantity ?? 1, status: RfidStatus.Created, warehouseId: input.warehouseId, labelTemplateId, actorId: actor.id });

      return { skuId: input.skuId ?? null, quantity: items.length, labelTemplateId, items };
    });
  }

  private async assignExistingEpcs(client: PoolClient, actor: SessionUser, input: GenerateRfidInput, epcs: string[], labelTemplateId: string | null) {
    const { rows } = await client.query<{
      id: string; epc: string; sku_id: string | null; status: RfidStatusValue; sku_name: string | null;
      warehouse_id: string | null; receipt_line_id: string | null; stocked_at: Date | null;
    }>(`SELECT t.id, t.epc, t.sku_id, t.status, t.warehouse_id, t.receipt_line_id, t.stocked_at, s.name AS sku_name
        FROM sasco.rfid_tags t LEFT JOIN sasco.skus s ON s.id = t.sku_id
        WHERE t.epc = ANY($1::varchar[]) ORDER BY t.epc FOR UPDATE OF t`, [epcs]);
    const existing = new Map(rows.map(tag => [tag.epc, tag]));
    const updates: string[] = [];
    const conflicts: { epc: string; reason: string }[] = [];
    for (const tag of rows) {
      if (tag.warehouse_id && (!actor.warehouseIds.includes(tag.warehouse_id) || (input.warehouseId && tag.warehouse_id !== input.warehouseId))) {
        conflicts.push({ epc: tag.epc, reason: 'thuộc kho khác' });
        continue;
      }
      if (tag.sku_id === input.skuId && tag.status !== RfidStatus.Void) continue;
      if (!tag.sku_id && (tag.status === RfidStatus.Created || tag.status === RfidStatus.Void) && !tag.receipt_line_id && !tag.stocked_at) {
        updates.push(tag.id);
        continue;
      }
      if ((tag.status !== RfidStatus.Created && tag.status !== RfidStatus.Void) || tag.warehouse_id || tag.receipt_line_id || tag.stocked_at) {
        conflicts.push({ epc: tag.epc, reason: 'đã phát sinh giao dịch kho' });
        continue;
      }
      if (tag.status !== RfidStatus.Void && (epcs.length !== 1 || !input.override)) {
        conflicts.push({ epc: tag.epc, reason: `đã được gán cho SKU ${tag.sku_name || 'khác'}` });
        continue;
      }
      updates.push(tag.id);
    }
    if (conflicts.length === 1 && epcs.length === 1 && conflicts[0].reason.startsWith('đã được gán cho SKU ')) {
      const sku = conflicts[0].reason.slice('đã được gán cho SKU '.length);
      throw new ConflictException({
        code: 'RFID_EPC_ALREADY_ASSIGNED',
        message: `EPC "${conflicts[0].epc}" đã được gán cho SKU "${sku}". Bạn có muốn đổi EPC này sang SKU hiện tại không?`,
        epcs: [conflicts[0].epc],
      });
    }
    if (conflicts.length) {
      throw new ConflictException({
        code: 'RFID_ASSIGNMENT_CONFLICT',
        message: `Không thể gán các thẻ sau:\n${conflicts.map(item => `• ${item.epc}: ${item.reason}`).join('\n')}\nBỏ chọn các thẻ này để gán phần còn lại.`,
        epcs: conflicts.map(item => item.epc),
      });
    }
    if (updates.length) {
      await client.query(`UPDATE sasco.rfid_tags
        SET sku_id = $2, status = $3, void_reason = NULL, label_template_id = COALESCE($4, label_template_id), ${updateAudit(5)}
        WHERE id = ANY($1::uuid[])`, [updates, input.skuId, RfidStatus.Created, labelTemplateId, actor.id]);
    }
    const missing = epcs.filter(epc => !existing.has(epc));
    const inserted = await this.insertCustomTags(client, { skuId: input.skuId ?? null, epcs: missing, status: RfidStatus.Created, labelTemplateId, actorId: actor.id });
    const ids = new Map([...rows, ...inserted].map(tag => [tag.epc, tag.id]));
    return epcs.map(epc => ({ epc, id: ids.get(epc)! }));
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
    const moved = tags.filter(t => (t.status !== RfidStatus.InStock && t.status !== RfidStatus.OnShelf) || t.warehouseId !== warehouseId).length;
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
    opts: { skuId: string | null; quantity: number; status: RfidStatusValue; warehouseId?: string; receiptLineId?: string; labelTemplateId: string | null; actorId: string },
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
    opts: { skuId: string | null; epcs: string[]; status: RfidStatusValue; warehouseId?: string; receiptLineId?: string; labelTemplateId: string | null; actorId: string },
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

  /** Lưu lại kho gần nhất trước khi xóa warehouse_id trên thẻ (sold/lost/void) để bộ lọc theo kho vẫn bám đúng cửa hàng/kho. */
  private async rememberLastWarehouse(client: PoolClient, tagId: string, warehouseId: string | null, actorId: string) {
    if (!warehouseId) return;
    await client.query(
      `INSERT INTO sasco.inventory_tag_locations(tag_id, warehouse_id, area_id, last_seen_at, device_code, created_by, updated_by)
       VALUES ($1, $2, NULL, now(), 'MANUAL', $3, $3)
       ON CONFLICT (tag_id) DO UPDATE
       SET warehouse_id = excluded.warehouse_id, last_seen_at = excluded.last_seen_at, device_code = excluded.device_code, updated_by = $3`,
      [tagId, warehouseId, actorId],
    );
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
      if (input.status === RfidStatus.InStock || input.status === RfidStatus.OnShelf) {
        const target = input.warehouseId!;
        if (!actor.warehouseIds.includes(target)) throw new ForbiddenException("Bạn không được gán vào kho này.");
        const wh = await client.query("SELECT active FROM sasco.warehouses WHERE id = $1", [target]);
        if (!wh.rowCount) throw new NotFoundException("Không tìm thấy kho.");
        if (!wh.rows[0].active) throw new BadRequestException("Kho đã ngừng hoạt động.");
        await client.query(
          `UPDATE sasco.rfid_tags SET status = $2, warehouse_id = $3, stocked_at = COALESCE(stocked_at, now()), ${updateAudit(4)} WHERE id = $1`,
          [id, input.status, target, actor.id]);
      } else {
        await this.rememberLastWarehouse(client, id, warehouseId, actor.id);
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
        if (input.status === RfidStatus.InStock || input.status === RfidStatus.OnShelf) {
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

      if (row.warehouseId && targetWarehouseId === null) {
        await this.rememberLastWarehouse(client, id, row.warehouseId, actor.id);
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
