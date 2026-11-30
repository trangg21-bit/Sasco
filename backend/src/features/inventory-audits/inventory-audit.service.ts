import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { SessionUser } from "../../admin/contracts";
import { Permission, WarehouseType } from "../../admin/keys";
import { DatabaseService } from "../../database.service";
import { orderBy } from "../../common/pagination";
import { RfidStatus } from "../rfid/entities/rfid-tag.entity";
import { MovementType } from "../inventory/entities/inventory.entity";
import { InventoryService } from "../inventory/inventory.service";
import { ReceiptReference, ReceiptStatus } from "../receipts/entities/receipt.entity";
import {
  InventoryAuditStatus as Status, InventoryAuditOpeningSource as Opening, InventoryAuditSnapshotKind as Snapshot,
  InventoryAuditMovementBucket as Bucket, InventoryAuditScanStatus as Scan, InventoryAuditReadClassification as Read,
  InventoryAuditDiscrepancyKind as Kind, InventoryAuditDiscrepancyStatus as Difference,
  InventoryAuditAdjustmentStatus as Adjustment, InventoryAuditEventType as Event, InventoryAuditHandoverBasis as Basis,
  InventoryAuditReferenceType as Reference, InventoryLedgerType as Ledger, InventoryAuditDecision as Decision,
  InventoryAuditConfirmation as Confirmation,
  InventoryAuditRealtime as Realtime,
} from "./inventory-audit.keys";
import { AuditTable as Table, camelRow, insertRecord, writeEvent } from "./inventory-audit.store";
import type { AssignLocations, AuditListQuery, CreateAudit, HandoverSignature } from "./dto/inventory-audit.dto";

@Injectable()
export class InventoryAuditService {
  constructor(private readonly db: DatabaseService, private readonly inventory: InventoryService) { }

  private permission(actor: SessionUser, permission: string) {
    if (!actor.permissions.includes(permission)) throw new ForbiddenException("Bạn không có quyền thực hiện thao tác này.");
  }
  private warehouse(actor: SessionUser, warehouse: string) {
    if (!actor.warehouseIds.includes(warehouse)) throw new ForbiddenException("Bạn không được gán vào kho này.");
  }
  async locked(c: PoolClient, actor: SessionUser, id: string) {
    const audit = (await c.query("SELECT * FROM sasco.inventory_audits WHERE id=$1 AND warehouse_id=ANY($2::uuid[]) FOR UPDATE", [id, actor.warehouseIds])).rows[0];
    if (!audit) throw new NotFoundException("Không tìm thấy phiên kiểm kê.");
    if ([Status.Closed, Status.Cancelled].includes(audit.status)) throw new ConflictException("Phiên đã hoàn tất, chỉ được xem lịch sử.");
    return audit;
  }
  async options(actor: SessionUser) {
    this.permission(actor, Permission.AuditsRead);
    const c = await this.db.pool.connect();
    try {
      const warehouses = (await c.query("SELECT id,code,name FROM sasco.warehouses WHERE id=ANY($1::uuid[]) AND active ORDER BY code", [actor.warehouseIds])).rows;
      const areas = (await c.query("SELECT id,warehouse_id,code,name FROM sasco.warehouse_areas WHERE warehouse_id=ANY($1::uuid[]) AND active ORDER BY code", [actor.warehouseIds])).rows;
      const shifts = (await c.query("SELECT * FROM sasco.shifts ORDER BY code")).rows;
      const users = (await c.query(`SELECT u.id,u.name,array_agg(uw.warehouse_id) AS warehouse_ids FROM sasco.users u
        JOIN sasco.user_warehouses uw ON uw.user_id=u.id WHERE u.active AND uw.warehouse_id=ANY($1::uuid[]) GROUP BY u.id ORDER BY u.name`, [actor.warehouseIds])).rows;
      return { warehouses, areas: areas.map(camelRow), shifts: shifts.map(camelRow), users: users.map(camelRow) };
    } finally { c.release(); }
  }
  async list(actor: SessionUser, input: AuditListQuery) {
    this.permission(actor, Permission.AuditsRead);
    const args = [actor.warehouseIds, input.warehouseId ?? null, input.status ?? null, `%${input.q ?? ""}%`, input.areaId ?? null, input.shiftId ?? null];
    const sorting = orderBy(input.sorting, { code: "a.code", warehouseName: "w.name", areaName: "ar.name", shiftName: "s.name", businessDate: "a.business_date", cutoffAt: "a.cutoff_at", giverName: "u.name", status: "a.status" }, "a.created_at DESC");
    const from = `FROM sasco.inventory_audits a JOIN sasco.warehouses w ON w.id=a.warehouse_id
      JOIN sasco.shifts s ON s.id=a.shift_id JOIN sasco.users u ON u.id=a.giver_id
      LEFT JOIN sasco.warehouse_areas ar ON ar.id=a.area_id
      WHERE a.warehouse_id=ANY($1::uuid[]) AND ($2::uuid IS NULL OR a.warehouse_id=$2)
      AND ($3::text IS NULL OR a.status=$3) AND (a.code ILIKE $4 OR w.name ILIKE $4)
      AND ($5::uuid IS NULL OR a.area_id=$5) AND ($6::uuid IS NULL OR a.shift_id=$6)`;
    const [total, rows] = await Promise.all([
      this.db.pool.query(`SELECT count(*)::int AS total ${from}`, args),
      this.db.pool.query(`SELECT a.id,a.code,a.warehouse_id,a.area_id,a.shift_id,a.opened_at,a.started_at,a.cutoff_at,
        a.previous_audit_id,a.opening_source,a.status,a.selected_run_id,a.snapshot_at,a.giver_id,a.receiver_id,a.counted_at,a.counted_by,
        a.handover_basis,a.giver_confirmed_at,a.receiver_confirmed_at,a.closed_at,a.closed_by,a.cancelled_at,a.cancelled_by,a.cancel_reason,
        a.note,a.created_at,a.created_by,a.updated_at,a.updated_by,to_char(a.business_date,'YYYY-MM-DD') AS business_date,
        w.name AS warehouse_name,w.code AS warehouse_code,s.name AS shift_name,u.name AS giver_name,ar.name AS area_name
        ${from} ORDER BY ${sorting},a.id LIMIT $7 OFFSET $8`, [...args, input.pageSize, (input.page - 1) * input.pageSize]),
    ]);
    const items = await this.attachListRevenues(rows.rows.map(camelRow));
    return { items, total: total.rows[0].total, page: input.page, pageSize: input.pageSize };
  }

  private async attachListRevenues(audits: Record<string, any>[]) {
    if (!audits.length) return audits;
    const warehouseIds = [...new Set(audits.map(a => String(a.warehouseId)))];
    const minStart = audits.reduce((min, a) => {
      const t = new Date(a.startedAt).getTime();
      return t < min ? t : min;
    }, Date.now());
    const nowMs = Date.now();
    const maxEnd = audits.reduce((max, a) => {
      const t = a.cutoffAt ? new Date(a.cutoffAt).getTime() : nowMs;
      return t > max ? t : max;
    }, nowMs);

    const saleRows = (await this.db.pool.query(
      `SELECT m.id, m.warehouse_id AS "warehouseId", m.sku_id AS "skuId", m.quantity_change AS "quantityChange",
              m.effective_at AS "effectiveAt", m.ref_type AS "refType", m.ref_id AS "refId",
              e.source_id AS "sourceId", e.document_code AS "documentCode"
       FROM sasco.inventory_movements m
       JOIN sasco.inventory_source_events e ON e.id = m.ref_id
       WHERE m.warehouse_id = ANY($1::uuid[])
         AND e.bucket = $2
         AND m.effective_at >= $3::timestamptz
         AND m.effective_at <= $4::timestamptz`,
      [warehouseIds, Bucket.Sale, new Date(minStart).toISOString(), new Date(maxEnd).toISOString()],
    )).rows as {
      id: string;
      warehouseId: string;
      skuId: string;
      quantityChange: number;
      effectiveAt: string | Date;
      refType: string | null;
      refId: string | null;
      sourceId: string | null;
      documentCode: string | null;
    }[];

    if (!saleRows.length) {
      return audits.map(a => ({ ...a, revenue: 0 }));
    }

    const docCodes = [...new Set(saleRows.map(m => String(m.documentCode || m.sourceId || "")).filter(Boolean))];
    const skuIds = [...new Set(saleRows.map(m => String(m.skuId || "")).filter(Boolean))];
    const [orderLineRows, skuRows] = await Promise.all([
      docCodes.length
        ? this.db.pool.query(
          `SELECT o.warehouse_id AS "warehouseId", o.code AS order_code, l.sku_id,
                  (SUM(l.line_total)::float8 / NULLIF(SUM(l.quantity), 0)) AS unit_price
           FROM sasco.sales_orders o
           JOIN sasco.sales_order_lines l ON l.order_id = o.id
           WHERE o.warehouse_id = ANY($1::uuid[]) AND o.status = 'paid' AND o.code = ANY($2::text[])
           GROUP BY o.warehouse_id, o.code, l.sku_id`,
          [warehouseIds, docCodes],
        )
        : Promise.resolve({ rows: [] as { warehouseId: string; order_code: string; sku_id: string; unit_price: number | null }[] }),
      skuIds.length
        ? this.db.pool.query(`SELECT id, price::float8 AS price FROM sasco.skus WHERE id = ANY($1::uuid[])`, [skuIds])
        : Promise.resolve({ rows: [] as { id: string; price: number | null }[] }),
    ]);

    const linePrices = new Map(
      orderLineRows.rows.map(r => [`${r.warehouseId}::${r.order_code}::${r.sku_id}`, Number(r.unit_price ?? 0)]),
    );
    const catalogPrices = new Map(skuRows.rows.map(r => [r.id, Number(r.price ?? 0)]));

    return audits.map(audit => {
      const startMs = new Date(audit.startedAt).getTime();
      const endMs = audit.cutoffAt && audit.status !== Status.Draft && audit.status !== Status.Working
        ? new Date(audit.cutoffAt).getTime()
        : nowMs;
      let revenue = 0;
      for (const m of saleRows) {
        if (m.warehouseId !== audit.warehouseId) continue;
        if (m.refType === Reference.Audit && m.refId === audit.previousAuditId) continue;
        const t = new Date(m.effectiveAt).getTime();
        if (t < startMs || t > endMs) continue;
        const qty = Math.abs(Number(m.quantityChange ?? 0));
        const doc = String(m.documentCode || m.sourceId || "");
        const unitPrice = linePrices.get(`${audit.warehouseId}::${doc}::${m.skuId}`) ?? catalogPrices.get(String(m.skuId)) ?? 0;
        revenue += qty * unitPrice;
      }
      return { ...audit, revenue };
    });
  }
  async detail(actor: SessionUser, id: string) {
    this.permission(actor, Permission.AuditsRead);
    const c = await this.db.pool.connect();
    try {
      // A single repeatable-read snapshot prevents mixing pre/post-reconciliation totals.
      await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const audit = (await c.query(`SELECT a.*,to_char(a.business_date,'YYYY-MM-DD') AS business_date,w.name AS warehouse_name,s.name AS shift_name,g.name AS giver_name,r.name AS receiver_name,ar.name AS area_name
        FROM sasco.inventory_audits a JOIN sasco.warehouses w ON w.id=a.warehouse_id JOIN sasco.shifts s ON s.id=a.shift_id
        JOIN sasco.users g ON g.id=a.giver_id LEFT JOIN sasco.users r ON r.id=a.receiver_id
        LEFT JOIN sasco.warehouse_areas ar ON ar.id=a.area_id WHERE a.id=$1 AND a.warehouse_id=ANY($2::uuid[])`, [id, actor.warehouseIds])).rows[0];
      if (!audit) throw new NotFoundException("Không tìm thấy phiên kiểm kê.");
      const result: Record<string, unknown> = { audit: camelRow(audit) };
      const tables = {
        lines: Table.Lines, tags: Table.Tags, movements: Table.Movements, movementTags: Table.MovementTags,
        runs: Table.Runs, reads: Table.Reads, differences: Table.Differences, evidence: Table.Evidence, adjustments: Table.Adjustments, events: Table.Events
      };
      for (const [key, table] of Object.entries(tables)) {
        result[key] = (await c.query(table === Table.Events
          ? `SELECT e.*,u.name AS actor_name FROM sasco.inventory_audit_events e JOIN sasco.users u ON u.id=e.created_by WHERE e.audit_id=$1 ORDER BY e.created_at,e.id`
          : table === Table.Tags
            ? `SELECT at.*,p.image AS product_image FROM sasco.inventory_audit_tags at
             LEFT JOIN sasco.skus k ON k.id=at.sku_id
             LEFT JOIN sasco.products p ON p.id=k.product_id
             WHERE at.audit_id=$1 ORDER BY at.created_at,at.id`
            : table === Table.Reads
              ? `SELECT r.*,
               CASE WHEN t.id IS NOT NULL THEN COALESCE(w.name, aw.name) ELSE NULL END AS warehouse_name,
               CASE WHEN t.id IS NOT NULL THEN COALESCE(wa.name, aar.name) ELSE NULL END AS area_name,
               k.name AS sku_name,
               k.code AS sku_code,
               pr.name AS product_name,
               pr.image AS product_image
             FROM sasco.inventory_audit_count_evidence r
             JOIN sasco.inventory_audits a ON a.id = r.audit_id
             JOIN sasco.warehouses aw ON aw.id = a.warehouse_id
             LEFT JOIN sasco.warehouse_areas aar ON aar.id = a.area_id
             LEFT JOIN sasco.rfid_tags t ON t.id = r.tag_id
             LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
             LEFT JOIN sasco.inventory_tag_locations itl ON itl.tag_id = t.id
             LEFT JOIN sasco.warehouse_areas wa ON wa.id = itl.area_id
             LEFT JOIN sasco.skus k ON k.id = r.sku_id
             LEFT JOIN sasco.products pr ON pr.id = k.product_id
             WHERE r.audit_id=$1 ORDER BY r.created_at, r.id`
              : table === Table.Differences
                ? `SELECT d.*,
               CASE WHEN t.id IS NOT NULL THEN COALESCE(w.name, aw.name) ELSE NULL END AS warehouse_name,
               CASE WHEN t.id IS NOT NULL THEN COALESCE(wa.name, d.last_seen_location, aar.name) ELSE NULL END AS area_name,
               k.name AS sku_name,
               k.code AS sku_code,
               pr.name AS product_name
             FROM sasco.inventory_audit_discrepancies d
             JOIN sasco.inventory_audits a ON a.id = d.audit_id
             JOIN sasco.warehouses aw ON aw.id = a.warehouse_id
             LEFT JOIN sasco.warehouse_areas aar ON aar.id = a.area_id
             LEFT JOIN sasco.rfid_tags t ON t.id = d.tag_id
             LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
             LEFT JOIN sasco.inventory_tag_locations itl ON itl.tag_id = t.id
             LEFT JOIN sasco.warehouse_areas wa ON wa.id = itl.area_id
             LEFT JOIN sasco.skus k ON k.id = d.sku_id
             LEFT JOIN sasco.products pr ON pr.id = k.product_id
             WHERE d.audit_id=$1 ORDER BY d.created_at, d.id`
                : `SELECT * FROM sasco.${table} WHERE audit_id=$1 ORDER BY created_at,id`, [id])).rows.map(camelRow);
      }
      if (audit.status === Status.Working) await this.workingView(c, audit, result);
      result.salesSummary = await this.computeSalesSummary(c, audit, result.movements as Record<string, any>[]);
      await c.query("COMMIT");
      return result;
    } catch (error) { await c.query("ROLLBACK"); throw error; }
    finally { c.release(); }
  }
  /** Tổng hợp số đơn, số sản phẩm và doanh thu đã bán trong phạm vi và khoảng thời gian của ca kiểm kê. */
  private async computeSalesSummary(
    c: PoolClient,
    audit: Record<string, any>,
    movements: Record<string, any>[],
  ): Promise<{ orderCount: number; itemCount: number; revenue: number }> {
    if (audit.status === Status.Scheduled) return { orderCount: 0, itemCount: 0, revenue: 0 };
    const saleMovements = movements.filter(m => m.bucket === Bucket.Sale);
    if (!saleMovements.length) return { orderCount: 0, itemCount: 0, revenue: 0 };

    const docCodes = [...new Set(saleMovements.map(m => String(m.documentCode || m.sourceId || "")).filter(Boolean))];
    const skuIds = [...new Set(saleMovements.map(m => String(m.skuId || "")).filter(Boolean))];

    const [orderLineRows, skuRows] = await Promise.all([
      docCodes.length
        ? c.query(
          `SELECT o.code AS order_code, l.sku_id,
               (SUM(l.line_total)::float8 / NULLIF(SUM(l.quantity), 0)) AS unit_price
             FROM sasco.sales_orders o
             JOIN sasco.sales_order_lines l ON l.order_id = o.id
             WHERE o.warehouse_id = $1 AND o.status = 'paid' AND o.code = ANY($2::text[])
             GROUP BY o.code, l.sku_id`,
          [audit.warehouse_id, docCodes],
        )
        : Promise.resolve({ rows: [] as { order_code: string; sku_id: string; unit_price: number | null }[] }),
      skuIds.length
        ? c.query(
          `SELECT id, price::float8 AS price FROM sasco.skus WHERE id = ANY($1::uuid[])`,
          [skuIds],
        )
        : Promise.resolve({ rows: [] as { id: string; price: number | null }[] }),
    ]);

    const linePrices = new Map(
      orderLineRows.rows.map(r => [`${r.order_code}::${r.sku_id}`, Number(r.unit_price ?? 0)]),
    );
    const catalogPrices = new Map(
      skuRows.rows.map(r => [r.id, Number(r.price ?? 0)]),
    );

    const orderKeys = new Set<string>();
    let itemCount = 0;
    let revenue = 0;
    for (const m of saleMovements) {
      const qty = Math.abs(Number(m.quantityChange ?? 0));
      const doc = String(m.documentCode || m.sourceId || "");
      orderKeys.add(doc || String(m.id));
      itemCount += qty;
      const unitPrice = linePrices.get(`${doc}::${m.skuId}`) ?? catalogPrices.get(String(m.skuId)) ?? 0;
      revenue += qty * unitPrice;
    }
    return { orderCount: orderKeys.size, itemCount, revenue };
  }

  async createArea(actor: SessionUser, input: { warehouseId: string; code: string; name: string }) {
    this.permission(actor, Permission.AuditsWrite); this.warehouse(actor, input.warehouseId);
    return this.db.transaction(async c => camelRow(await insertRecord(c, Table.Areas,
      { warehouse_id: input.warehouseId, code: input.code, name: input.name }, actor.id)));
  }

  /** Read-only projection while trading; final snapshots are persisted only by snapshot(). */
  private async workingView(c: PoolClient, audit: Record<string, any>, result: Record<string, unknown>) {
    const movements = (await c.query(`SELECT m.*,e.bucket,e.source_system,e.source_id,e.document_code,e.counter_code,u.name AS operator_name
      FROM sasco.inventory_movements m LEFT JOIN sasco.inventory_source_events e ON e.id=m.ref_id
      JOIN sasco.users u ON u.id=m.created_by WHERE m.warehouse_id=$1
      AND m.effective_at >= (SELECT started_at FROM sasco.inventory_audits WHERE id=$2)
      AND NOT (m.ref_type=$3 AND m.ref_id IS NOT DISTINCT FROM $4::uuid) ORDER BY m.effective_at,m.id`,
      [audit.warehouse_id, audit.id, Reference.Audit, audit.previous_audit_id])).rows;
    const lines = new Map((result.lines as Record<string, any>[]).map(l => [l.skuId, { ...l }]));
    const projected: Record<string, unknown>[] = [], links: Record<string, unknown>[] = [];
    for (const m of movements) {
      let tags = (await c.query(`SELECT t.id,t.sku_id,t.epc,x.area_id FROM sasco.inventory_movement_tag_links x
        JOIN sasco.rfid_tags t ON t.id=x.tag_id WHERE x.movement_id=$1`, [m.id])).rows;
      if (!tags.length && m.type === Ledger.Receipt) tags = (await c.query(`SELECT t.id,t.sku_id,t.epc,l.area_id
        FROM sasco.rfid_tags t JOIN sasco.receipt_lines r ON r.id=t.receipt_line_id
        LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id WHERE r.receipt_id=$1 AND t.sku_id=$2`, [m.ref_id, m.sku_id])).rows;
      if (audit.area_id) tags = tags.filter(t => t.area_id === audit.area_id);
      if (!tags.length) continue;
      if (!lines.has(m.sku_id)) {
        const sku = (await c.query(`SELECT s.code,s.name,p.unit FROM sasco.skus s JOIN sasco.products p ON p.id=s.product_id WHERE s.id=$1`, [m.sku_id])).rows[0];
        lines.set(m.sku_id, {
          id: m.sku_id, skuId: m.sku_id, skuCode: sku?.code ?? m.sku_id,
          productName: sku?.name ?? m.sku_id, unitName: sku?.unit ?? "Đơn vị", groupName: "",
          openingQuantity: 0, receiptQuantity: 0, returnQuantity: 0, soldQuantity: 0, issueQuantity: 0,
          adjustmentQuantity: 0, actualQuantity: null, differenceQuantity: null, handoverQuantity: null
        });
      }
      const bucket = m.bucket ?? (m.type === Ledger.Adjust ? Bucket.Adjustment : m.quantity_change > 0 ? Bucket.Receipt : Bucket.Issue);
      const quantity = Math.sign(m.quantity_change) * tags.length;
      const line = lines.get(m.sku_id)!;
      const field = {
        [Bucket.Receipt]: "receiptQuantity", [Bucket.Return]: "returnQuantity", [Bucket.Sale]: "soldQuantity",
        [Bucket.Issue]: "issueQuantity", [Bucket.Adjustment]: "adjustmentQuantity"
      }[bucket as typeof Bucket[keyof typeof Bucket]];
      line[field] += bucket === Bucket.Sale || bucket === Bucket.Issue ? -quantity : quantity;
      projected.push(camelRow({
        ...m, id: m.id, audit_id: audit.id, movement_id: m.id, bucket, quantity_change: quantity,
        source_type: m.ref_type, source_id: m.source_id ?? m.ref_id, document_code: m.document_code ?? m.ref_id
      }));
      for (const tag of tags) links.push(camelRow({
        id: `${m.id}-${tag.id}`, audit_id: audit.id,
        movement_snapshot_id: m.id, sku_id: tag.sku_id, tag_id: tag.id, epc: tag.epc
      }));
    }
    for (const line of lines.values()) line.expectedQuantity = line.openingQuantity + line.receiptQuantity + line.returnQuantity
      - line.soldQuantity - line.issueQuantity + line.adjustmentQuantity;
    result.lines = [...lines.values()]; result.movements = projected; result.movementTags = links;
    const current = (await c.query(`SELECT t.id AS tag_id,t.sku_id,t.epc,t.status AS tag_status FROM sasco.rfid_tags t
      LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id WHERE t.warehouse_id=$1 AND t.status=ANY($2::text[])
      AND ($3::uuid IS NULL OR (l.warehouse_id=$1 AND l.area_id=$3))`, [audit.warehouse_id, [RfidStatus.InStock, RfidStatus.OnShelf], audit.area_id])).rows;
    result.tags = [...result.tags as Record<string, unknown>[], ...current.map(t => camelRow({
      ...t,
      id: t.tag_id, snapshot_kind: Snapshot.Expected
    }))];
  }
  async assignLocations(actor: SessionUser, input: AssignLocations) {
    if (!actor.permissions.includes(Permission.AuditsWrite) && !actor.permissions.includes(Permission.RfidWrite)) {
      throw new ForbiddenException("Bạn không có quyền thực hiện thao tác này.");
    }
    this.warehouse(actor, input.warehouseId);
    if (input.receiptId) {
      this.permission(actor, Permission.ReceiptsRead);
      this.permission(actor, Permission.RfidWrite);
    }
    const placements = "placements" in input ? input.placements : [input];
    const areaByEpc = new Map(placements.flatMap(({ areaId, epcs }) =>
      epcs.map((epc) => [epc, areaId] as const)));
    const areaIds = [...new Set(areaByEpc.values())];
    return this.db.transaction(async c => {
      const receipt = input.receiptId ? (await c.query<{ warehouse_id: string; code: string; status: string }>(
        "SELECT warehouse_id,code,status FROM sasco.receipts WHERE id=$1 AND deleted_at IS NULL AND warehouse_id=ANY($2::uuid[]) FOR UPDATE",
        [input.receiptId, actor.warehouseIds],
      )).rows[0] : undefined;
      if (input.receiptId && !receipt) throw new NotFoundException("Không tìm thấy phiếu nhập.");
      if (receipt && receipt.status !== ReceiptStatus.Completed) throw new ConflictException("Chỉ đưa hàng lên kệ từ phiếu nhập đã hoàn tất.");
      const sourceId = receipt?.warehouse_id ?? input.warehouseId;
      const warehouseIds = [...new Set([sourceId, input.warehouseId])];
      const locations = (await c.query<{ id: string; type: string }>(
        "SELECT id,type FROM sasco.warehouses WHERE id=ANY($1::uuid[]) AND active ORDER BY id FOR UPDATE", [warehouseIds],
      )).rows;
      if (locations.length !== warehouseIds.length)
        throw new BadRequestException("Kho/cửa hàng không tồn tại hoặc đã ngừng hoạt động.");
      if (receipt && (locations.find(w => w.id === input.warehouseId)?.type !== WarehouseType.Store ||
        (sourceId !== input.warehouseId && locations.find(w => w.id === sourceId)?.type !== WarehouseType.Warehouse)))
        throw new BadRequestException("Chọn cửa hàng để đưa hàng từ kho lên kệ.");
      if ((await c.query("SELECT id FROM sasco.warehouse_areas WHERE id=ANY($1::uuid[]) AND warehouse_id=$2 AND active ORDER BY id FOR SHARE", [areaIds, input.warehouseId])).rowCount !== areaIds.length)
        throw new BadRequestException("Khu vực không thuộc kho hoặc đã ngừng hoạt động.");
      if ((await c.query("SELECT 1 FROM sasco.inventory_audits WHERE warehouse_id=ANY($1::uuid[]) AND status<>ALL($2::text[])", [warehouseIds, [Status.Scheduled, Status.Working, Status.Closed, Status.Cancelled]])).rowCount)
        throw new ConflictException("Không thay đổi phân khu khi kho hoặc cửa hàng đang kiểm kê.");
      const epcs = [...areaByEpc.keys()];
      const tags = (await c.query<{ id: string; epc: string; sku_id: string; warehouse_id: string; area_id: string | null }>(
        `SELECT t.id,t.epc,t.sku_id,t.warehouse_id,l.area_id FROM sasco.rfid_tags t
         LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id AND l.warehouse_id=t.warehouse_id
         WHERE t.epc=ANY($1::text[]) AND t.warehouse_id=ANY($2::uuid[]) AND t.status=ANY($3::text[])
         AND ($4::uuid IS NULL OR EXISTS (SELECT 1 FROM sasco.receipt_tag_reads r WHERE r.receipt_id=$4 AND r.tag_id=t.id))
         ORDER BY t.id FOR UPDATE OF t`,
        [epcs, warehouseIds, [RfidStatus.InStock, RfidStatus.OnShelf], input.receiptId ?? null],
      )).rows;
      if (tags.length !== epcs.length) throw new BadRequestException(receipt
        ? "Mọi EPC phải thuộc phiếu nhập và đang tồn tại kho nhận hoặc cửa hàng đã chọn."
        : "Mọi EPC phải đang tồn trong kho được chọn.");
      if (receipt && input.receiptId) {
        const movingBySku = new Map<string, typeof tags>();
        for (const tag of tags) {
          if (tag.warehouse_id === input.warehouseId) continue;
          const group = movingBySku.get(tag.sku_id) ?? [];
          group.push(tag);
          movingBySku.set(tag.sku_id, group);
        }
        for (const [skuId, moving] of movingBySku) {
          const tagIds = moving.map(t => t.id);
          for (const [warehouseId, quantityChange, areas] of [
            [sourceId, -moving.length, moving.map(t => t.area_id)],
            [input.warehouseId, moving.length, moving.map(t => areaByEpc.get(t.epc)!)],
          ] as const) {
            const movementId = randomUUID();
            await this.inventory.apply(c, {
              warehouseId, skuId, quantityChange, movementId,
              type: MovementType.Transfer, refType: ReceiptReference.Type, refId: input.receiptId,
              note: `Đưa hàng từ kho lên kệ theo phiếu ${receipt.code}`, actorId: actor.id
            });
            await c.query(`INSERT INTO sasco.inventory_movement_tag_links (movement_id,tag_id,area_id)
              SELECT $1,tag_id,area_id FROM unnest($2::uuid[],$3::uuid[]) AS links(tag_id,area_id)`, [movementId, tagIds, areas]);
          }
        }
      }
      for (const tag of tags) await c.query(`INSERT INTO sasco.inventory_tag_locations
        (tag_id,warehouse_id,area_id,last_seen_at,device_code,created_by,updated_by) VALUES ($1,$2,$3,clock_timestamp(),$4,$5,$5)
        ON CONFLICT(tag_id) DO UPDATE SET warehouse_id=excluded.warehouse_id,area_id=excluded.area_id,last_seen_at=excluded.last_seen_at,device_code=excluded.device_code,updated_by=$5`,
        [tag.id, input.warehouseId, areaByEpc.get(tag.epc), Reference.Audit, actor.id]);
      await c.query(
        `UPDATE sasco.rfid_tags SET status=$2, updated_at=now(), updated_by=$3, warehouse_id=$4 WHERE id=ANY($1::uuid[])`,
        [tags.map(t => t.id), RfidStatus.OnShelf, actor.id, input.warehouseId],
      );
      return { assigned: tags.length };
    });
  }

  /** Copy current identities; SKU joins are optional until the other member's migrations are present. */
  private async ensureLine(c: PoolClient, audit: string, sku: string, actor: string) {
    if ((await c.query("SELECT 1 FROM sasco.inventory_audit_lines WHERE audit_id=$1 AND sku_id=$2", [audit, sku])).rowCount) return;
    let label = { code: sku, name: `SKU ${sku}`, unit: "Đơn vị", group_name: "" };
    if ((await c.query("SELECT to_regclass('sasco.skus') AS table_name")).rows[0].table_name) {
      const hasCategories = (await c.query("SELECT to_regclass('sasco.product_groups') IS NOT NULL AND to_regclass('sasco.units') IS NOT NULL AS present")).rows[0].present;
      const row = (await c.query(hasCategories
        ? `SELECT s.code,s.name,coalesce(u.symbol,u.name,p.unit) AS unit,coalesce(g.name,'') AS group_name
          FROM sasco.skus s JOIN sasco.products p ON p.id=s.product_id LEFT JOIN sasco.units u ON u.id=p.unit_id
          LEFT JOIN sasco.product_groups g ON g.id=p.product_group_id WHERE s.id=$1`
        : "SELECT s.code,s.name,p.unit,'' AS group_name FROM sasco.skus s JOIN sasco.products p ON p.id=s.product_id WHERE s.id=$1", [sku])).rows[0];
      if (row) label = row;
    }
    await insertRecord(c, Table.Lines, {
      audit_id: audit, sku_id: sku, sku_code: label.code, product_name: label.name,
      unit_name: label.unit, group_name: label.group_name, opening_quantity: 0
    }, actor);
  }
  /** Schedule only: no stock capture and no lock on trading. All dates are created atomically. */
  async create(actor: SessionUser, input: CreateAudit) {
    this.permission(actor, Permission.AuditsWrite); this.warehouse(actor, input.warehouseId);
    return this.db.transaction(async c => {
      if (!(await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 AND active FOR UPDATE", [input.warehouseId])).rowCount)
        throw new BadRequestException("Kho đã ngừng hoạt động.");
      if (input.areaId && !(await c.query("SELECT 1 FROM sasco.warehouse_areas WHERE id=$1 AND warehouse_id=$2 AND active", [input.areaId, input.warehouseId])).rowCount)
        throw new BadRequestException("Khu vực không thuộc kho hoặc đã ngừng hoạt động.");
      if (!(await c.query("SELECT 1 FROM sasco.shifts WHERE id=$1", [input.shiftId])).rowCount)
        throw new BadRequestException("Ca làm việc không tồn tại.");
      for (const userId of [input.giverId, input.receiverId]) {
        if (!(await c.query(`SELECT 1 FROM sasco.users u JOIN sasco.user_warehouses uw ON uw.user_id=u.id
          WHERE u.id=$1 AND uw.warehouse_id=$2 AND u.active`, [userId, input.warehouseId])).rowCount)
          throw new BadRequestException("Người giao/nhận phải đang hoạt động và được gán vào kho.");
      }
      const ids: string[] = [];
      for (let day = Date.parse(input.businessDate); day <= Date.parse(input.endDate ?? input.businessDate); day += 86400000) {
        const date = new Date(day).toISOString().slice(0, 10);
        if ((await c.query(`SELECT 1 FROM sasco.inventory_audits WHERE warehouse_id=$1 AND area_id IS NOT DISTINCT FROM $2::uuid
          AND business_date=$3 AND shift_id=$4 AND status<>$5`, [input.warehouseId, input.areaId, date, input.shiftId, Status.Cancelled])).rowCount)
          throw new ConflictException(`Đã có phiên cho ngày ${date}, ca và phạm vi này.`);
        const audit = await insertRecord(c, Table.Audits, {
          code: `KK-${date.replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
          warehouse_id: input.warehouseId, area_id: input.areaId, shift_id: input.shiftId, business_date: date,
          status: Status.Scheduled, giver_id: input.giverId, receiver_id: input.receiverId, note: input.note,
        }, actor.id);
        await writeEvent(c, audit.id, actor.id, Event.Created);
        ids.push(audit.id);
      }
      return { id: ids[0], ids };
    });
  }

  async startShift(actor: SessionUser, id: string) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const audit = await this.locked(c, actor, id);
      if (audit.status !== Status.Scheduled) throw new ConflictException("Chỉ bắt đầu phiên chưa bắt đầu.");
      await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 AND active FOR UPDATE", [audit.warehouse_id]);
      const today = (await c.query("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD') AS day")).rows[0].day;
      const date = typeof audit.business_date === "string" ? audit.business_date.slice(0, 10)
        : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(audit.business_date);
      if (date > today) throw new ConflictException("Chưa đến ngày nghiệp vụ của phiên.");
      if ((await c.query(`SELECT 1 FROM sasco.inventory_audits WHERE warehouse_id=$1 AND id<>$2
        AND status<>ALL($3::text[]) AND (area_id IS NULL OR $4::uuid IS NULL OR area_id=$4)`,
        [audit.warehouse_id, id, [Status.Scheduled, Status.Closed, Status.Cancelled], audit.area_id])).rowCount)
        throw new ConflictException("Cần chốt hoặc hủy phiên đang hoạt động trong cùng phạm vi trước.");
      if ((await c.query(`SELECT 1 FROM sasco.inventory_audits a JOIN sasco.shifts s ON s.id=a.shift_id
        JOIN sasco.shifts selected ON selected.id=$5 WHERE a.warehouse_id=$1 AND a.id<>$2 AND a.status=$3
        AND (a.area_id IS NULL OR $4::uuid IS NULL OR a.area_id=$4)
        AND (a.business_date < $6::date OR (a.business_date=$6::date AND s.start_time < selected.start_time))`,
        [audit.warehouse_id, id, Status.Scheduled, audit.area_id, audit.shift_id, date])).rowCount)
        throw new ConflictException("Cần xử lý phiên đã lên lịch trước đó trước khi bắt đầu ca này.");
      const previous = (await c.query(`SELECT id,cutoff_at::text AS cutoff_at FROM sasco.inventory_audits a WHERE warehouse_id=$1
        AND area_id IS NOT DISTINCT FROM $2::uuid AND status=$3 ORDER BY a.cutoff_at DESC LIMIT 1`,
        [audit.warehouse_id, audit.area_id, Status.Closed])).rows[0];
      const now = (await c.query("SELECT clock_timestamp()::text AS now")).rows[0].now;
      const opening = previous ? (await c.query("SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_tags WHERE audit_id=$1 AND snapshot_kind=$2", [previous.id, Snapshot.Handover])).rows
        : (await c.query(`SELECT t.id AS tag_id,t.sku_id,t.epc FROM sasco.rfid_tags t
          LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id WHERE t.warehouse_id=$1 AND t.status=ANY($2::text[])
          AND ($3::uuid IS NULL OR (l.warehouse_id=$1 AND l.area_id=$3))`, [audit.warehouse_id, [RfidStatus.InStock, RfidStatus.OnShelf], audit.area_id])).rows;
      await c.query(`UPDATE sasco.inventory_audits SET status=$2,opened_at=$3,started_at=$4,
        previous_audit_id=$5,opening_source=$6,updated_by=$7 WHERE id=$1`,
        [id, Status.Working, now, previous?.cutoff_at ?? now, previous?.id ?? null,
          previous ? Opening.PreviousHandover : Opening.InitialSnapshot, actor.id]);
      for (const tag of opening) {
        await this.ensureLine(c, id, tag.sku_id, actor.id);
        await insertRecord(c, Table.Tags, {
          audit_id: id, sku_id: tag.sku_id, tag_id: tag.tag_id,
          epc: tag.epc, snapshot_kind: Snapshot.Opening, tag_status: RfidStatus.InStock
        }, actor.id);
      }
      await c.query(`UPDATE sasco.inventory_audit_lines l SET opening_quantity=(SELECT count(*) FROM sasco.inventory_audit_tags t
        WHERE t.audit_id=l.audit_id AND t.sku_id=l.sku_id AND t.snapshot_kind=$2) WHERE l.audit_id=$1`, [id, Snapshot.Opening]);
      await writeEvent(c, id, actor.id, Event.ShiftStarted);
      return { id };
    });
  }

  async snapshot(actor: SessionUser, id: string) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const audit = await this.locked(c, actor, id);
      if (audit.status !== Status.Working) throw new ConflictException("Chỉ chụp tồn cuối ca cho phiên đang làm việc.");
      await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 FOR UPDATE", [audit.warehouse_id]);
      const cutoff = (await c.query("SELECT clock_timestamp()::text AS cutoff")).rows[0].cutoff;
      // The warehouse lock serializes stock postings with this cutoff.
      await c.query("UPDATE sasco.inventory_audits SET status=$2,cutoff_at=$3,snapshot_at=$3,updated_by=$4 WHERE id=$1", [id, Status.Draft, cutoff, actor.id]);
      const current = (await c.query(`SELECT t.*,l.last_seen_at,l.device_code AS last_seen_device,ar.name AS last_seen_location
        FROM sasco.rfid_tags t LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id
        LEFT JOIN sasco.warehouse_areas ar ON ar.id=l.area_id WHERE t.warehouse_id=$1 AND t.status=ANY($2::text[])
        AND ($3::uuid IS NULL OR (l.warehouse_id=$1 AND l.area_id=$3))`, [audit.warehouse_id, [RfidStatus.InStock, RfidStatus.OnShelf], audit.area_id])).rows;
      const opening = (await c.query("SELECT * FROM sasco.inventory_audit_tags WHERE audit_id=$1 AND snapshot_kind=$2", [id, Snapshot.Opening])).rows;
      const expectedIds = new Set(opening.map(t => t.tag_id));
      for (const tag of current) await this.ensureLine(c, id, tag.sku_id, actor.id);
      {
        const movements = (await c.query(`SELECT m.*,m.effective_at::text AS effective_at_text,e.source_system,e.source_id,e.bucket,e.document_code,e.counter_code,u.name AS operator_name
          FROM sasco.inventory_movements m LEFT JOIN sasco.inventory_source_events e ON e.id=m.ref_id JOIN sasco.users u ON u.id=m.created_by
          WHERE m.warehouse_id=$1 AND m.effective_at >= (SELECT started_at FROM sasco.inventory_audits WHERE id=$2) AND m.effective_at < $3
          AND NOT (m.ref_type=$4 AND m.ref_id IS NOT DISTINCT FROM $5::uuid) ORDER BY m.effective_at,m.id`,
          [audit.warehouse_id, id, cutoff, Reference.Audit, audit.previous_audit_id])).rows;
        for (const m of movements) {
          let tags = (await c.query(`SELECT t.*,x.area_id FROM sasco.inventory_movement_tag_links x JOIN sasco.rfid_tags t ON t.id=x.tag_id
            WHERE x.movement_id=$1`, [m.id])).rows;
          if (!tags.length && m.type === Ledger.Receipt) tags = (await c.query(`SELECT t.*,l.area_id FROM sasco.rfid_tags t
            JOIN sasco.receipt_lines rl ON rl.id=t.receipt_line_id LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id
            WHERE rl.receipt_id=$1 AND t.sku_id=$2`, [m.ref_id, m.sku_id])).rows;
          if (tags.length !== Math.abs(m.quantity_change)) throw new ConflictException("Có biến động tồn chưa có chi tiết EPC. Cần đồng bộ nguồn trước khi tạo phiên kế tiếp.");
          if (audit.area_id) tags = tags.filter(t => t.area_id === audit.area_id);
          if (!tags.length) continue;
          await this.ensureLine(c, id, m.sku_id, actor.id);
          const bucket = m.bucket ?? (m.type === Ledger.Adjust ? Bucket.Adjustment : m.quantity_change > 0 ? Bucket.Receipt : Bucket.Issue);
          const movement = await insertRecord(c, Table.Movements, {
            audit_id: id, sku_id: m.sku_id, movement_id: m.id,
            bucket, quantity_change: Math.sign(m.quantity_change) * tags.length, effective_at: m.effective_at_text,
            source_system: m.source_system ?? Reference.Audit, source_type: m.ref_type, source_id: m.source_id ?? m.ref_id,
            source_line_id: m.id, document_code: m.document_code ?? m.ref_id, counter_code: m.counter_code, operator_name: m.operator_name
          }, actor.id);
          for (const tag of tags) {
            if (m.quantity_change > 0) expectedIds.add(tag.id); else expectedIds.delete(tag.id);
            await insertRecord(c, Table.MovementTags, {
              audit_id: id, movement_snapshot_id: movement.id,
              sku_id: tag.sku_id, tag_id: tag.id, epc: tag.epc
            }, actor.id);
          }
        }
        const currentIds = new Set(current.map(t => t.id));
        if (expectedIds.size !== currentIds.size || [...expectedIds].some(id => !currentIds.has(id)))
          throw new ConflictException("RFID hiện tại không khớp tồn bàn giao và sổ biến động. Cần đối soát nguồn, không tự sửa tồn đầu ca.");
      }
      for (const tag of current) await insertRecord(c, Table.Tags, {
        audit_id: id, sku_id: tag.sku_id, tag_id: tag.id,
        epc: tag.epc, snapshot_kind: Snapshot.Expected, tag_status: tag.status, last_seen_at: tag.last_seen_at,
        last_seen_location: tag.last_seen_location, last_seen_device: tag.last_seen_device
      }, actor.id);
      await c.query(`UPDATE sasco.inventory_audit_lines l SET
        opening_quantity=(SELECT count(*) FROM sasco.inventory_audit_tags t WHERE t.audit_id=l.audit_id AND t.sku_id=l.sku_id AND t.snapshot_kind=$2),
        receipt_quantity=coalesce((SELECT sum(quantity_change) FROM sasco.inventory_audit_movements m WHERE m.audit_id=l.audit_id AND m.sku_id=l.sku_id AND bucket=$3),0),
        return_quantity=coalesce((SELECT sum(quantity_change) FROM sasco.inventory_audit_movements m WHERE m.audit_id=l.audit_id AND m.sku_id=l.sku_id AND bucket=$4),0),
        sold_quantity=-coalesce((SELECT sum(quantity_change) FROM sasco.inventory_audit_movements m WHERE m.audit_id=l.audit_id AND m.sku_id=l.sku_id AND bucket=$5),0),
        issue_quantity=-coalesce((SELECT sum(quantity_change) FROM sasco.inventory_audit_movements m WHERE m.audit_id=l.audit_id AND m.sku_id=l.sku_id AND bucket=$6),0),
        adjustment_quantity=coalesce((SELECT sum(quantity_change) FROM sasco.inventory_audit_movements m WHERE m.audit_id=l.audit_id AND m.sku_id=l.sku_id AND bucket=$7),0),updated_by=$8
        WHERE l.audit_id=$1`, [id, Snapshot.Opening, Bucket.Receipt, Bucket.Return, Bucket.Sale, Bucket.Issue, Bucket.Adjustment, actor.id]);
      await writeEvent(c, id, actor.id, Event.SnapshotTaken);
      return { id };
    });
  }

  async startScan(actor: SessionUser, id: string, deviceCode: string, restart = false) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const audit = await this.locked(c, actor, id);
      if ((await c.query("SELECT 1 FROM sasco.inventory_audit_adjustments WHERE audit_id=$1 AND status<>$2", [id, Adjustment.Rejected])).rowCount)
        throw new ConflictException("Phiên có đề nghị điều chỉnh. Hãy xử lý trước; đã áp dụng điều chỉnh thì không quét lại.");
      if (audit.status === Status.Counted) await c.query("UPDATE sasco.inventory_audits SET status=$2 WHERE id=$1", [id, Status.Reconciling]);
      const activeRun = audit.status === Status.Counting && audit.selected_run_id
        ? (await c.query("SELECT * FROM sasco.inventory_audit_scan_runs WHERE audit_id=$1 AND id=$2 FOR UPDATE", [id, audit.selected_run_id])).rows[0]
        : null;
      if (restart) {
        if (!activeRun || activeRun.status !== Scan.Scanning) throw new ConflictException("Chỉ có thể quét lại khi lượt quét hiện tại đã tạm dừng.");
        await c.query("UPDATE sasco.inventory_audit_scan_runs SET status=$3,finished_at=clock_timestamp(),updated_by=$4 WHERE audit_id=$1 AND id=$2", [id, audit.selected_run_id, Scan.Discarded, actor.id]);
      } else if (![Status.Draft, Status.Reconciling, Status.Counted].includes(audit.status)) {
        throw new ConflictException("Phiên đang có lượt quét.");
      }
      await c.query("UPDATE sasco.inventory_audits SET status=$2,giver_confirmed_at=NULL,receiver_confirmed_at=NULL,giver_signature=NULL,receiver_signature=NULL,counted_at=NULL,counted_by=NULL,updated_by=$3 WHERE id=$1", [id, Status.Counting, actor.id]);
      const runNo = (await c.query("SELECT coalesce(max(run_no),0)+1 AS n FROM sasco.inventory_audit_scan_runs WHERE audit_id=$1", [id])).rows[0].n;
      const run = await insertRecord(c, Table.Runs, { audit_id: id, run_no: runNo, device_code: deviceCode, started_at: new Date() }, actor.id);
      // A supplemental run carries forward valid reads from the selected completed run.
      // The operator only needs to scan tags that were missed; final counts remain cumulative.
      if ([Status.Reconciling, Status.Counted].includes(audit.status) && audit.selected_run_id) {
        const previousReads = (await c.query(`SELECT r.epc,r.tag_id,r.sku_id,r.classification,r.tag_status,r.read_count,r.first_read_at,r.last_read_at
          FROM sasco.inventory_audit_scan_reads r JOIN sasco.inventory_audit_scan_runs sr ON sr.id=r.run_id
          WHERE r.audit_id=$1 AND r.run_id=$2 AND r.classification=$3 AND sr.status=$4 ORDER BY r.epc`,
          [id, audit.selected_run_id, Read.Valid, Scan.Completed])).rows;
        for (const read of previousReads) await c.query(`INSERT INTO sasco.inventory_audit_scan_reads
          (id,audit_id,run_id,epc,tag_id,sku_id,classification,tag_status,read_count,first_read_at,last_read_at,created_by,updated_by)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)`,
          [randomUUID(), id, run.id, read.epc, read.tag_id, read.sku_id, read.classification, read.tag_status,
          read.read_count, read.first_read_at, read.last_read_at, actor.id]);
      }
      await c.query("UPDATE sasco.inventory_audits SET selected_run_id=$2 WHERE id=$1", [id, run.id]);
      await writeEvent(c, id, actor.id, Event.ScanStarted, { runId: run.id });
      return { runId: run.id };
    });
  }
  async read(actor: SessionUser, id: string, runId: string, epcs: string[]) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const audit = await this.locked(c, actor, id);
      const run = (await c.query("SELECT * FROM sasco.inventory_audit_scan_runs WHERE audit_id=$1 AND id=$2 AND status=$3", [id, runId, Scan.Scanning])).rows[0];
      if (audit.status !== Status.Counting || !run || audit.selected_run_id !== runId) throw new ConflictException("Lượt quét không còn nhận dữ liệu.");
      const acceptedEpcs: string[] = [];
      for (const epc of epcs) {
        const found = (await c.query(`SELECT t.*,l.area_id,l.warehouse_id AS last_warehouse_id FROM sasco.rfid_tags t LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id WHERE epc=$1`, [epc])).rows[0];
        const visible = found && (!found.warehouse_id || actor.warehouseIds.includes(found.warehouse_id))
          && (!found.last_warehouse_id || actor.warehouseIds.includes(found.last_warehouse_id));
        const tag = visible ? found : undefined;
        // Tem chưa được gán SKU không thuộc phạm vi kiểm kê; bỏ qua, không lưu EPC lạ.
        if (!tag?.sku_id) continue;
        const classification = !tag ? Read.Unknown : tag.status === RfidStatus.Sold ? Read.Sold : (tag.status !== RfidStatus.InStock && tag.status !== RfidStatus.OnShelf) ? Read.InvalidStatus
          : tag.warehouse_id !== audit.warehouse_id || (audit.area_id && audit.area_id !== tag.area_id) ? Read.WrongLocation : Read.Valid;
        await c.query(`INSERT INTO sasco.inventory_audit_scan_reads
          (id,audit_id,run_id,epc,tag_id,sku_id,classification,tag_status,first_read_at,last_read_at,created_by,updated_by)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp(),clock_timestamp(),$9,$9)
          ON CONFLICT (run_id,epc) DO UPDATE SET read_count=inventory_audit_scan_reads.read_count+1,last_read_at=clock_timestamp(),updated_by=$9`,
          [randomUUID(), id, runId, epc, tag?.id ?? null, tag?.sku_id ?? null, classification, tag?.status ?? null, actor.id]);
        acceptedEpcs.push(epc);
        if (classification === Read.Valid) await c.query(`INSERT INTO sasco.inventory_tag_locations
          (tag_id,warehouse_id,area_id,last_seen_at,device_code,created_by,updated_by) VALUES ($1,$2,$3,clock_timestamp(),$4,$5,$5)
          ON CONFLICT(tag_id) DO UPDATE SET last_seen_at=excluded.last_seen_at,device_code=excluded.device_code,updated_by=$5`,
          [tag.id, audit.warehouse_id, audit.area_id ?? tag.area_id ?? null, run.device_code, actor.id]);
      }
      return { received: acceptedEpcs.length, acceptedEpcs };
    });
  }
  async complete(actor: SessionUser, id: string, runId: string, manualCount: number | null) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const audit = await this.locked(c, actor, id);
      if (audit.status !== Status.Counting || audit.selected_run_id !== runId) throw new ConflictException("Phiên không ở bước quét.");
      await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 FOR UPDATE", [audit.warehouse_id]);
      const changed = await c.query("UPDATE sasco.inventory_audit_scan_runs SET status=$3,finished_at=clock_timestamp(),manual_count=$4,updated_by=$5 WHERE audit_id=$1 AND id=$2 AND status=$6 RETURNING id", [id, runId, Scan.Completed, manualCount, actor.id, Scan.Scanning]);
      if (!changed.rowCount) throw new ConflictException("Lượt quét đã kết thúc.");
      const reads = (await c.query("SELECT * FROM sasco.inventory_audit_count_evidence WHERE run_id=$1", [runId])).rows;
      for (const read of reads.filter(r => r.classification === Read.Valid)) await this.ensureLine(c, id, read.sku_id, actor.id);
      await c.query(`UPDATE sasco.inventory_audit_lines l SET actual_quantity=(SELECT count(*) FROM sasco.inventory_audit_count_evidence r
        WHERE r.run_id=$2 AND r.sku_id=l.sku_id AND r.classification=$3),updated_by=$4 WHERE audit_id=$1`, [id, runId, Read.Valid, actor.id]);
      const expected = (await c.query("SELECT * FROM sasco.inventory_audit_tags WHERE audit_id=$1 AND snapshot_kind=$2", [id, Snapshot.Expected])).rows;
      const valid = new Set(reads.filter(r => r.classification === Read.Valid).map(r => r.epc));
      const expectedEpcs = new Set(expected.map(r => r.epc));
      for (const tag of expected.filter(t => !valid.has(t.epc))) await insertRecord(c, Table.Differences, {
        audit_id: id, run_id: runId, epc: tag.epc, tag_id: tag.tag_id, sku_id: tag.sku_id, kind: Kind.Missing,
        last_seen_at: tag.last_seen_at, last_seen_location: tag.last_seen_location, last_seen_device: tag.last_seen_device
      }, actor.id);
      for (const read of reads) {
        if (read.classification === Read.Unknown) continue;
        if (read.classification === Read.Sold || (read.classification === Read.Valid && expectedEpcs.has(read.epc))) continue;
        // Expected EPC with invalid status is already represented as missing.
        if (expectedEpcs.has(read.epc)) continue;
        await insertRecord(c, Table.Differences, {
          audit_id: id, run_id: runId, epc: read.epc, tag_id: read.tag_id, sku_id: read.sku_id,
          kind: read.classification === Read.Valid ? Kind.Unexpected : read.classification
        }, actor.id);
      }
      await c.query("UPDATE sasco.inventory_audits SET status=$2,updated_by=$3 WHERE id=$1", [id, Status.Reconciling, actor.id]);
      await writeEvent(c, id, actor.id, Event.ScanCompleted, { runId });
      await writeEvent(c, id, actor.id, Event.Reconciled, { runId });
      return { id };
    });
  }

  async resolve(actor: SessionUser, id: string, input: { discrepancyId: string; reasonCode: string; reasonNote: string }) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const a = await this.locked(c, actor, id);
      if (a.status !== Status.Reconciling) throw new ConflictException("Chỉ xử lý chênh lệch tại bước đối chiếu.");
      const changed = await c.query(`UPDATE sasco.inventory_audit_discrepancies SET status=$4,reason_code=$5,reason_note=$6,
        resolved_at=clock_timestamp(),resolved_by=$7,updated_by=$7 WHERE audit_id=$1 AND id=$2 AND run_id=$3 RETURNING id`,
        [id, input.discrepancyId, a.selected_run_id, Difference.Accepted, input.reasonCode, input.reasonNote, actor.id]);
      if (!changed.rowCount) throw new NotFoundException("Không tìm thấy chênh lệch của lượt quét hiện tại.");
      await writeEvent(c, id, actor.id, Event.DiscrepancyResolved, input);
      return { id };
    });
  }
  async evidence(actor: SessionUser, id: string, input: { discrepancyId: string; sourceSystem: string; sourceType: string; sourceId: string; occurredAt: string; note: string }) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const a = await this.locked(c, actor, id);
      if (a.status !== Status.Reconciling || !(await c.query("SELECT 1 FROM sasco.inventory_audit_discrepancies WHERE audit_id=$1 AND id=$2 AND run_id=$3", [id, input.discrepancyId, a.selected_run_id])).rowCount)
        throw new ConflictException("Chỉ thêm chứng cứ cho chênh lệch đang đối chiếu.");
      return camelRow(await insertRecord(c, Table.Evidence, {
        audit_id: id, discrepancy_id: input.discrepancyId, source_system: input.sourceSystem,
        source_type: input.sourceType, source_id: input.sourceId, occurred_at: input.occurredAt, details: JSON.stringify({ note: input.note })
      }, actor.id));
    });
  }
  async requestAdjustment(actor: SessionUser, id: string, input: { discrepancyId: string; reason: string }) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const a = await this.locked(c, actor, id);
      if (a.status !== Status.Reconciling) throw new ConflictException("Chỉ đề nghị điều chỉnh tại bước đối chiếu.");
      const d = (await c.query("SELECT * FROM sasco.inventory_audit_discrepancies WHERE audit_id=$1 AND id=$2 AND run_id=$3", [id, input.discrepancyId, a.selected_run_id])).rows[0];
      if (!d || ![Kind.Missing, Kind.Unexpected].includes(d.kind) || !d.tag_id || d.status !== Difference.Accepted)
        throw new BadRequestException("Chỉ điều chỉnh EPC thiếu/thừa đã xác định nguyên nhân.");
      return camelRow(await insertRecord(c, Table.Adjustments, {
        audit_id: id, discrepancy_id: d.id,
        quantity_change: d.kind === Kind.Missing ? -1 : 1, reason: input.reason
      }, actor.id));
    });
  }
  async reviewAdjustment(actor: SessionUser, id: string, adjustmentId: string, decision: string) {
    this.permission(actor, Permission.AuditsApprove);
    return this.db.transaction(async c => {
      const audit = await this.locked(c, actor, id);
      if (audit.status !== Status.Reconciling) throw new ConflictException("Phiên không ở bước xử lý điều chỉnh.");
      const a = (await c.query(`SELECT a.*,d.tag_id,d.sku_id,d.run_id FROM sasco.inventory_audit_adjustments a
        JOIN sasco.inventory_audit_discrepancies d ON d.id=a.discrepancy_id WHERE a.audit_id=$1 AND a.id=$2 FOR UPDATE OF a`, [id, adjustmentId])).rows[0];
      if (!a || a.status !== Adjustment.Pending || a.run_id !== audit.selected_run_id) throw new ConflictException("Đề nghị không còn chờ duyệt.");
      await writeEvent(c, id, actor.id, Event.AdjustmentReviewed, { adjustmentId, decision });
      if (decision === Decision.Reject) {
        await c.query("UPDATE sasco.inventory_audit_adjustments SET status=$2,reviewed_at=clock_timestamp(),reviewed_by=$3,updated_by=$3 WHERE id=$1", [a.id, Adjustment.Rejected, actor.id]);
      } else {
        const tag = (await c.query("SELECT * FROM sasco.rfid_tags WHERE id=$1 FOR UPDATE", [a.tag_id])).rows[0];
        if ((tag.status !== RfidStatus.InStock && tag.status !== RfidStatus.OnShelf) || tag.warehouse_id !== audit.warehouse_id)
          throw new ConflictException("Trạng thái RFID đã thay đổi; không thể điều chỉnh theo kết quả cũ.");
        // Ensure the materialized balance existed and agreed with the authoritative pre-adjustment EPC stock.
        const balance = (await c.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2 FOR UPDATE", [audit.warehouse_id, a.sku_id])).rows[0];
        const tagCount = Number((await c.query("SELECT count(*) FROM sasco.rfid_tags WHERE warehouse_id=$1 AND sku_id=$2 AND status=ANY($3::text[])", [audit.warehouse_id, a.sku_id, [RfidStatus.InStock, RfidStatus.OnShelf]])).rows[0].count);
        if (!balance) throw new ConflictException("SKU chưa có số dư tồn; cần xác lập tồn trước khi điều chỉnh.");
        if (a.quantity_change < 0 && balance.quantity !== tagCount) throw new ConflictException("Sổ tồn và RFID chưa khớp. Cần xử lý EPC thừa hoặc đối soát nhập/xuất trước.");
        if (a.quantity_change > 0) {
          const notPosted = Number((await c.query(`SELECT count(*) FROM sasco.inventory_audit_discrepancies d
            WHERE d.audit_id=$1 AND d.run_id=$2 AND d.sku_id=$3 AND d.kind=$4 AND NOT EXISTS
            (SELECT 1 FROM sasco.inventory_audit_adjustments x WHERE x.discrepancy_id=d.id AND x.status=$5)`,
            [id, audit.selected_run_id, a.sku_id, Kind.Unexpected, Adjustment.Applied])).rows[0].count);
          if (balance.quantity + notPosted !== tagCount) throw new ConflictException("EPC thừa đã có trong số dư hoặc nguồn tồn chưa khớp; không cộng tồn lần nữa.");
        }
        const movement = await insertRecord(c, Table.Ledger, {
          warehouse_id: audit.warehouse_id, sku_id: a.sku_id,
          type: Ledger.Adjust, quantity_change: a.quantity_change, quantity_after: balance.quantity + a.quantity_change,
          ref_type: Reference.Audit, ref_id: id, note: a.reason
        }, actor.id);
        const location = (await c.query("SELECT area_id FROM sasco.inventory_tag_locations WHERE tag_id=$1", [tag.id])).rows[0];
        await c.query("INSERT INTO sasco.inventory_movement_tag_links(movement_id,tag_id,area_id) VALUES ($1,$2,$3)", [movement.id, tag.id, audit.area_id ?? location?.area_id ?? null]);
        await c.query("UPDATE sasco.inventory_balances SET quantity=quantity+$3,last_movement_at=clock_timestamp(),updated_by=$4 WHERE warehouse_id=$1 AND sku_id=$2", [audit.warehouse_id, a.sku_id, a.quantity_change, actor.id]);
        if (a.quantity_change < 0) await c.query("UPDATE sasco.rfid_tags SET status=$2,warehouse_id=NULL,updated_by=$3 WHERE id=$1", [tag.id, RfidStatus.Lost, actor.id]);
        await c.query(`UPDATE sasco.inventory_audit_adjustments SET status=$2,reviewed_at=clock_timestamp(),reviewed_by=$3,
          applied_at=clock_timestamp(),applied_by=$3,movement_id=$4,updated_by=$3 WHERE id=$1`, [a.id, Adjustment.Applied, actor.id, movement.id]);
        await writeEvent(c, id, actor.id, Event.AdjustmentApplied, { adjustmentId: a.id, movementId: movement.id });
      }
      return { id };
    });
  }
  async count(actor: SessionUser, id: string) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      const a = await this.locked(c, actor, id);
      if (a.status !== Status.Reconciling) throw new ConflictException("Phiên chưa sẵn sàng xác nhận kiểm đếm.");
      if ((await c.query("SELECT 1 FROM sasco.inventory_audit_discrepancies WHERE audit_id=$1 AND run_id=$2 AND kind<>$4 AND status=ANY($3::text[])", [id, a.selected_run_id, [Difference.Open, Difference.Recount], Kind.Unknown])).rowCount
        || (await c.query("SELECT 1 FROM sasco.inventory_audit_adjustments WHERE audit_id=$1 AND status=ANY($2::text[])", [id, [Adjustment.Pending, Adjustment.Approved]])).rowCount)
        throw new ConflictException("Cần xử lý hết chênh lệch và đề nghị điều chỉnh trước khi xác nhận.");
      await c.query("UPDATE sasco.inventory_audits SET status=$2,counted_at=clock_timestamp(),counted_by=$3,updated_by=$3 WHERE id=$1", [id, Status.Counted, actor.id]);
      await writeEvent(c, id, actor.id, Event.Counted);
      return { id };
    });
  }
  async confirm(actor: SessionUser, id: string, role: string, signature?: HandoverSignature) {
    this.permission(actor, Permission.AuditsClose);
    return this.db.transaction(async c => {
      const a = await this.locked(c, actor, id);
      if (a.status !== Status.Counted) throw new ConflictException("Phải xác nhận kết quả kiểm đếm trước.");
      const isGiver = role === Confirmation.Giver;
      const confirmedAt = isGiver ? "giver_confirmed_at" : "receiver_confirmed_at";
      const signatureColumn = isGiver ? "giver_signature" : "receiver_signature";
      if (a[confirmedAt] && (!signature || a[signatureColumn])) return { id };
      await c.query(`UPDATE sasco.inventory_audits SET ${confirmedAt}=clock_timestamp(), ${signatureColumn}=$3, updated_by=$2 WHERE id=$1`,
        [id, actor.id, signature ? JSON.stringify(signature) : null]);
      await writeEvent(c, id, actor.id, Event.HandoverConfirmed, { role, signed: !!signature });
      await c.query("SELECT pg_notify($1,$2)", [Realtime.Channel, id]);
      return { id };
    });
  }
  async close(actor: SessionUser, id: string, basis: string) {
    this.permission(actor, Permission.AuditsClose);
    return this.db.transaction(async c => {
      const a = await this.locked(c, actor, id);
      if (a.status !== Status.Counted || !a.giver_confirmed_at || !a.receiver_confirmed_at) throw new ConflictException("Cần xác nhận kiểm đếm và đủ xác nhận người giao/nhận.");
      await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 FOR UPDATE", [a.warehouse_id]);
      await c.query("DELETE FROM sasco.inventory_audit_tags WHERE audit_id=$1 AND snapshot_kind=$2", [id, Snapshot.Handover]);
      await c.query(`UPDATE sasco.inventory_audit_lines SET handover_quantity=CASE WHEN $2=$3 THEN expected_quantity ELSE actual_quantity END,updated_by=$4 WHERE audit_id=$1`, [id, basis, Basis.System, actor.id]);
      const tags = basis === Basis.System
        ? (await c.query("SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_tags WHERE audit_id=$1 AND snapshot_kind=$2", [id, Snapshot.Expected])).rows
        : (await c.query("SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_count_evidence WHERE run_id=$1 AND classification=$2", [a.selected_run_id, Read.Valid])).rows;
      for (const tag of tags) await insertRecord(c, Table.Tags, {
        audit_id: id, sku_id: tag.sku_id, tag_id: tag.tag_id, epc: tag.epc,
        snapshot_kind: Snapshot.Handover, tag_status: RfidStatus.InStock
      }, actor.id);
      // Handover is at cutoff. Later POS sales are replayed from the ledger by the next shift.
      const sold = new Set((await c.query(`SELECT tag_id FROM sasco.inventory_audit_post_cutoff_sales
        WHERE audit_id=$1`, [id])).rows.map(row => row.tag_id));
      const current = (await c.query(`SELECT t.id FROM sasco.rfid_tags t LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id
        WHERE t.warehouse_id=$1 AND t.status=ANY($2::text[]) AND ($3::uuid IS NULL OR l.area_id=$3)`, [a.warehouse_id, [RfidStatus.InStock, RfidStatus.OnShelf], a.area_id])).rows;
      const ids = new Set(tags.map(t => t.tag_id).filter(tagId => !sold.has(tagId)));
      if (current.length !== ids.size || current.some(t => !ids.has(t.id))) throw new ConflictException("Tồn RFID đã thay đổi sau khi chụp số liệu. Cần đối soát trước khi chốt.");
      await c.query("UPDATE sasco.inventory_audits SET status=$2,handover_basis=$3,closed_at=clock_timestamp(),closed_by=$4,updated_by=$4 WHERE id=$1", [id, Status.Closed, basis, actor.id]);
      await writeEvent(c, id, actor.id, Event.Closed, { basis });
      await c.query("SELECT pg_notify($1,$2)", [Realtime.Channel, id]);
      return { id };
    });
  }
  async cancel(actor: SessionUser, id: string, reason: string) {
    this.permission(actor, Permission.AuditsWrite);
    return this.db.transaction(async c => {
      await this.locked(c, actor, id);
      if ((await c.query("SELECT 1 FROM sasco.inventory_audit_adjustments WHERE audit_id=$1 AND status=$2", [id, Adjustment.Applied])).rowCount)
        throw new ConflictException("Phiên đã áp dụng điều chỉnh, cần hoàn tất bàn giao.");
      await c.query("UPDATE sasco.inventory_audits SET status=$2,cancelled_at=clock_timestamp(),cancelled_by=$3,cancel_reason=$4,updated_by=$3 WHERE id=$1", [id, Status.Cancelled, actor.id, reason]);
      await writeEvent(c, id, actor.id, Event.Cancelled, { reason });
      return { id };
    });
  }
}
