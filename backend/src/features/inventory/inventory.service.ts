import { ConflictException, Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { auditColumns, insertAudit, newEntityId } from "../../common/entities";
import { offsetOf, orderBy, Page } from "../../common/pagination";
import { listAssignedWarehouses } from "../../common/warehouses";
import { DatabaseService } from "../../database.service";
import { SkusService } from "../skus/skus.service";
import { BalanceListQuery, MovementListQuery } from "./dto/inventory.dto";
import { InventoryBalanceView, InventoryMovementView, MovementTypeValue } from "./entities/inventory.entity";

/** Một thay đổi tồn kho. `quantityChange` dương = tăng, âm = giảm. */
export interface StockChange {
  warehouseId: string;
  skuId: string;
  quantityChange: number;
  type: MovementTypeValue;
  /** Chứng từ gây ra biến động */
  refType: string;
  refId: string;
  note?: string;
  actorId: string;
  /** Mã biến động do bên gọi cấp trước (để gắn thêm dữ liệu, vd liên kết EPC); bỏ trống thì tự sinh. */
  movementId?: string;
}

const BALANCE_SORTABLE = { warehouseName: "w.name", skuCode: "k.code", quantity: "b.quantity", lastMovementAt: "b.last_movement_at", updatedAt: "b.updated_at" };
const MOVEMENT_SORTABLE = { createdAt: "m.created_at", warehouseName: "w.name", skuCode: "k.code", type: "m.type", quantityChange: "m.quantity_change", quantityAfter: "m.quantity_after" };

@Injectable()
export class InventoryService {
  constructor(private readonly db: DatabaseService, private readonly skus: SkusService) {}

  /**
   * Ghi một biến động tồn: cập nhật `inventory_balances` và thêm một dòng `inventory_movements`.
   * Phải gọi bên trong giao dịch của chứng từ gây ra (vd hoàn tất phiếu nhập) để hai bên cùng thành công hoặc cùng hủy.
   * Giảm quá số tồn thì ném 409.
   */
  async apply(client: Pick<PoolClient, "query">, change: StockChange): Promise<number> {
    if (!Number.isInteger(change.quantityChange) || change.quantityChange === 0) throw new Error("Số lượng biến động tồn không hợp lệ");
    let after: number;
    try {
      // Tăng: upsert. Giảm: phải UPDATE dòng có sẵn, vì CHECK (quantity >= 0) kiểm tra dòng INSERT đề xuất (số âm)
      // trước khi ON CONFLICT gộp, nên upsert với số âm luôn bị từ chối dù tồn đủ.
      const balance = change.quantityChange > 0
        ? await client.query(
          `INSERT INTO sasco.inventory_balances (warehouse_id, sku_id, quantity, last_movement_at, created_by, updated_by)
           VALUES ($1, $2, $3, now(), $4, $4)
           ON CONFLICT (warehouse_id, sku_id) DO UPDATE
             SET quantity = sasco.inventory_balances.quantity + EXCLUDED.quantity, last_movement_at = now(), updated_by = $4
           RETURNING quantity`,
          [change.warehouseId, change.skuId, change.quantityChange, change.actorId],
        )
        : await client.query(
          `UPDATE sasco.inventory_balances SET quantity = quantity + $3, last_movement_at = now(), updated_by = $4
           WHERE warehouse_id = $1 AND sku_id = $2 RETURNING quantity`,
          [change.warehouseId, change.skuId, change.quantityChange, change.actorId],
        );
      if (!balance.rowCount) throw new ConflictException("Tồn kho không đủ để thực hiện thao tác.");
      after = balance.rows[0].quantity;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23514") throw new ConflictException("Tồn kho không đủ để thực hiện thao tác.");
      throw error;
    }
    const audit = insertAudit(9);
    try {
      await client.query(
        `INSERT INTO sasco.inventory_movements (id, warehouse_id, sku_id, type, quantity_change, quantity_after, ref_type, ref_id, note, ${audit.columns})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $10, ${audit.values})`,
        [change.movementId ?? newEntityId(), change.warehouseId, change.skuId, change.type, change.quantityChange, after, change.refType, change.refId, change.actorId, change.note ?? null],
      );
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23514"
        && "message" in error && typeof error.message === "string"
        && error.message.includes("Kho đang kiểm kê cuối ca")) {
        throw new ConflictException("Kho đang có phiên kiểm kê cuối ca chờ bàn giao. Hoàn tất ký bàn giao hoặc hủy phiên kiểm kê trước khi nhập kho.");
      }
      throw error;
    }
    return after;
  }

  /** SKU đang hoạt động theo từ khóa (mã / tên), cho ô chọn SKU khi lọc. */
  skuOptions(q: string | undefined) { return this.skus.options(q); }

  /** Kho người dùng được gán, cho ô chọn kho khi lọc. */
  myWarehouses(actor: SessionUser) { return listAssignedWarehouses(this.db.pool, actor); }

  /** Tồn hiện tại theo (kho, SKU). Chỉ thấy kho được gán cho người dùng. */
  async balances(actor: SessionUser, query: BalanceListQuery): Promise<Page<InventoryBalanceView>> {
    const values: unknown[] = [actor.warehouseIds];
    const where = ["b.warehouse_id = ANY($1::uuid[])"];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replace("?", `$${values.length}`)); };
    if (query.warehouseId) add("b.warehouse_id = ?", query.warehouseId);
    if (query.skuId) add("b.sku_id = ?", query.skuId);
    if (query.inStock) where.push("b.quantity > 0");
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.inventory_balances b WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `SELECT b.warehouse_id AS "warehouseId", w.name AS "warehouseName", b.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName", b.quantity,
         b.last_movement_at AS "lastMovementAt", ${auditColumns("b")}
       FROM sasco.inventory_balances b JOIN sasco.warehouses w ON w.id = b.warehouse_id JOIN sasco.skus k ON k.id = b.sku_id
       WHERE ${clause}
       ORDER BY ${orderBy(query.sorting, BALANCE_SORTABLE, "w.name, b.sku_id")}, b.warehouse_id, b.sku_id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as InventoryBalanceView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  /** Lịch sử biến động (truy vết, đối soát). */
  async movements(actor: SessionUser, query: MovementListQuery): Promise<Page<InventoryMovementView>> {
    const values: unknown[] = [actor.warehouseIds];
    const where = ["m.warehouse_id = ANY($1::uuid[])"];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replace("?", `$${values.length}`)); };
    if (query.warehouseId) add("m.warehouse_id = ?", query.warehouseId);
    if (query.skuId) add("m.sku_id = ?", query.skuId);
    if (query.type) add("m.type = ?", query.type);
    if (query.refType) add("m.ref_type = ?", query.refType);
    if (query.refId) add("m.ref_id = ?", query.refId);
    if (query.dateFrom) add("m.created_at >= ?::date", query.dateFrom);
    if (query.dateTo) add("m.created_at < (?::date + 1)", query.dateTo);
    const clause = where.join(" AND ");
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.inventory_movements m WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `SELECT m.id, m.warehouse_id AS "warehouseId", w.name AS "warehouseName", m.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName", m.type,
         m.quantity_change AS "quantityChange", m.quantity_after AS "quantityAfter", m.ref_type AS "refType", m.ref_id AS "refId",
         CASE WHEN m.ref_type = 'receipt' THEN r.code END AS "refCode", m.note, u.name AS "createdByName", ${auditColumns("m")}
       FROM sasco.inventory_movements m
       JOIN sasco.warehouses w ON w.id = m.warehouse_id
       JOIN sasco.skus k ON k.id = m.sku_id
       JOIN sasco.users u ON u.id = m.created_by
       LEFT JOIN sasco.receipts r ON m.ref_type = 'receipt' AND r.id = m.ref_id
       WHERE ${clause}
       ORDER BY ${orderBy(query.sorting, MOVEMENT_SORTABLE, "m.created_at DESC")}, m.id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as InventoryMovementView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }
}
