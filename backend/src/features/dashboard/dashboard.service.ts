import { Injectable } from "@nestjs/common";
import { SessionUser } from "../../admin/contracts";
import { DatabaseService } from "../../database.service";
import { OverviewQuery } from "./dto/dashboard.dto";
import {
  AttentionStatus, DashboardAttentionItem, DashboardKpis, DashboardMovementDay, DashboardNotification, DashboardOverview,
  DashboardRecentReceipt, DashboardRfid, DashboardValueGroup, NotificationKind,
} from "./entities/dashboard.entity";

import { Period, resolvePeriod } from "./dashboard.period";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const RECENT_RECEIPT_LIMIT = 5;
const ATTENTION_LIMIT = 20;
const NOTIFY_STOCK_LIMIT = 10;
const UNGROUPED = "Chưa phân nhóm";

/** Giá vốn bình quân gia quyền mỗi SKU từ các dòng phiếu nhập đã hoàn tất có đơn giá. */
const AVG_COST = `avg_cost AS (
  SELECT rl.sku_id, SUM(rl.quantity::numeric * rl.unit_cost) / NULLIF(SUM(rl.quantity), 0) AS cost
  FROM sasco.receipt_lines rl JOIN sasco.receipts r ON r.id = rl.receipt_id
  WHERE r.status = 'completed' AND r.deleted_at IS NULL AND rl.unit_cost IS NOT NULL
  GROUP BY rl.sku_id
)`;

/** Dòng tồn kèm SKU, sản phẩm, nhóm và giá trị. SKU ngừng hoạt động vẫn còn tồn nên vẫn tính vào tồn / giá trị; SKU đã xóa thì không. */
const STOCK = `stock AS (
  SELECT b.warehouse_id, b.sku_id, b.quantity, k.code AS sku_code, k.name AS sku_name, k.min_stock, k.active AS sku_active,
         COALESCE(u.name, p.unit) AS unit, pg.id AS group_id, pg.name AS group_name,
         b.quantity::numeric * COALESCE(c.cost, 0) AS value
  FROM sasco.inventory_balances b
  JOIN sasco.skus k ON k.id = b.sku_id AND k.deleted_at IS NULL
  JOIN sasco.products p ON p.id = k.product_id
  LEFT JOIN sasco.units u ON u.id = p.unit_id
  LEFT JOIN sasco.product_groups pg ON pg.id = p.product_group_id
  LEFT JOIN avg_cost c ON c.sku_id = b.sku_id
  WHERE b.warehouse_id = ANY($1::uuid[]) AND ($2::uuid IS NULL OR b.warehouse_id = $2::uuid)
)`;

@Injectable()
export class DashboardService {
  constructor(private readonly db: DatabaseService) {}

  /** Toàn bộ số liệu màn hình Tổng quan kho, chỉ trong các kho người dùng được gán. */
  async overview(actor: SessionUser, query: OverviewQuery): Promise<DashboardOverview> {
    const scope = [actor.warehouseIds, query.warehouseId ?? null];
    const period = resolvePeriod(query);
    const [kpis, movements, recentReceipts, rfid, valueByGroup, attention] = await Promise.all([
      this.kpis(scope),
      this.movements(scope, period),
      this.recentReceipts(scope),
      this.rfid(scope),
      this.valueByGroup(scope),
      this.attention(scope),
    ]);
    return {
      updatedAt: new Date().toISOString(),
      kpis,
      ...period,
      movements: movements.days,
      inboundTotal: movements.inbound,
      outboundTotal: movements.outbound,
      recentReceipts,
      rfid,
      valueByGroup,
      attention,
    };
  }

  /** Cảnh báo cho chuông: SKU hết hàng trong các kho được gán. */
  async notifications(actor: SessionUser): Promise<DashboardNotification[]> {
    const stock = await this.db.pool.query(
      `WITH ${AVG_COST}, ${STOCK}
       SELECT s.warehouse_id AS "warehouseId", s.sku_id AS "skuId", s.sku_code AS "skuCode", s.sku_name AS "skuName", w.name AS "warehouseName"
       FROM stock s JOIN sasco.warehouses w ON w.id = s.warehouse_id
       WHERE s.quantity = 0 AND s.sku_active ORDER BY w.name, s.sku_code LIMIT $3`,
      [actor.warehouseIds, null, NOTIFY_STOCK_LIMIT],
    );
    return stock.rows.map((r): DashboardNotification => ({
      id: `out:${r.warehouseId}:${r.skuId}`, kind: NotificationKind.OutOfStock,
      title: `Hết hàng: ${r.skuCode}`, description: `${r.skuName} · ${r.warehouseName}`,
    }));
  }

  private async kpis(scope: unknown[]): Promise<DashboardKpis> {
    const row = (await this.db.pool.query(
      `WITH ${AVG_COST}, ${STOCK}
       SELECT
         (SELECT count(DISTINCT sku_id) FILTER (WHERE quantity > 0) FROM stock)::int AS "skuInStock",
         (SELECT count(*) FROM sasco.skus WHERE deleted_at IS NULL)::int AS "skuTotal",
         (SELECT count(*) FROM sasco.products WHERE deleted_at IS NULL)::int AS "productTotal",
         COALESCE((SELECT sum(value) FROM stock), 0)::float8 AS "stockValue",
         (SELECT count(*) FROM stock WHERE sku_active AND quantity > 0 AND min_stock > 0 AND quantity < min_stock)::int AS "lowCount",
         (SELECT count(*) FROM stock WHERE sku_active AND quantity = 0)::int AS "outCount"`,
      scope,
    )).rows[0];
    return row;
  }

  /**
   * Nhập (quantity_change > 0) và xuất (< 0) trong khoảng [dateFrom, dateTo] theo giờ Việt Nam,
   * gom theo ngày hoặc tháng; kỳ không phát sinh trả 0.
   */
  private async movements(scope: unknown[], period: Period) {
    const rows = (await this.db.pool.query(
      `WITH series AS (
         SELECT d AS bucket FROM generate_series(
           date_trunc($5::text, $3::date::timestamp), date_trunc($5::text, $4::date::timestamp),
           CASE WHEN $5::text = 'month' THEN interval '1 month' ELSE interval '1 day' END) AS d
       ), moved AS (
         SELECT date_trunc($5::text, m.effective_at AT TIME ZONE '${TIME_ZONE}') AS bucket,
                COALESCE(sum(m.quantity_change) FILTER (WHERE m.quantity_change > 0), 0)::float8 AS inbound,
                COALESCE(-sum(m.quantity_change) FILTER (WHERE m.quantity_change < 0), 0)::float8 AS outbound
         FROM sasco.inventory_movements m
         WHERE m.warehouse_id = ANY($1::uuid[]) AND ($2::uuid IS NULL OR m.warehouse_id = $2::uuid)
           AND m.effective_at >= $3::date::timestamp AT TIME ZONE '${TIME_ZONE}'
           AND m.effective_at < ($4::date + 1)::timestamp AT TIME ZONE '${TIME_ZONE}'
         GROUP BY 1
       )
       SELECT to_char(s.bucket, 'YYYY-MM-DD') AS date, COALESCE(v.inbound, 0)::float8 AS inbound, COALESCE(v.outbound, 0)::float8 AS outbound
       FROM series s LEFT JOIN moved v ON v.bucket = s.bucket ORDER BY s.bucket`,
      [...scope, period.dateFrom, period.dateTo, period.granularity],
    )).rows as DashboardMovementDay[];
    return {
      days: rows,
      inbound: rows.reduce((t, r) => t + r.inbound, 0),
      outbound: rows.reduce((t, r) => t + r.outbound, 0),
    };
  }

  /** Các phiếu nhập hoàn tất mới tạo gần nhất (theo thời điểm tạo), không phụ thuộc kỳ thống kê. */
  private async recentReceipts(scope: unknown[]): Promise<DashboardRecentReceipt[]> {
    const rows = (await this.db.pool.query(
      `SELECT r.id, r.code, r.supplier_name AS party, w.name AS "warehouseName", r.created_at AS "createdAt", r.total_quantity AS quantity
       FROM sasco.receipts r JOIN sasco.warehouses w ON w.id = r.warehouse_id
       WHERE r.status = 'completed' AND r.deleted_at IS NULL AND r.warehouse_id = ANY($1::uuid[]) AND ($2::uuid IS NULL OR r.warehouse_id = $2::uuid)
       ORDER BY r.created_at DESC, r.code DESC LIMIT ${RECENT_RECEIPT_LIMIT}`,
      scope,
    )).rows as (Omit<DashboardRecentReceipt, "createdAt"> & { createdAt: Date })[];
    return rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  /** Số tem RFID theo trạng thái: "Trong kho" theo kho đang xem, các trạng thái khác (không gắn kho) toàn hệ thống. */
  private async rfid(scope: unknown[]): Promise<DashboardRfid> {
    const rows = (await this.db.pool.query(
      `SELECT t.status, count(*)::int AS n FROM sasco.rfid_tags t
       WHERE t.status NOT IN ('in_stock', 'on_shelf') OR (t.warehouse_id = ANY($1::uuid[]) AND ($2::uuid IS NULL OR t.warehouse_id = $2::uuid))
       GROUP BY t.status`,
      scope,
    )).rows as { status: string; n: number }[];
    const n = (status: string) => rows.find(r => r.status === status)?.n ?? 0;
    return { created: n("created"), inStock: n("in_stock") + n("on_shelf"), sold: n("sold"), lost: n("lost"), void: n("void") };
  }

  private async valueByGroup(scope: unknown[]): Promise<DashboardValueGroup[]> {
    return (await this.db.pool.query(
      `WITH ${AVG_COST}, ${STOCK}
       SELECT group_id AS "groupId", COALESCE(group_name, '${UNGROUPED}') AS name, sum(value)::float8 AS value
       FROM stock GROUP BY group_id, group_name HAVING sum(value) > 0 ORDER BY sum(value) DESC`,
      scope,
    )).rows as DashboardValueGroup[];
  }

  /** SKU hết hàng hoặc dưới mức tồn tối thiểu, tệ nhất lên đầu. */
  private async attention(scope: unknown[]): Promise<{ total: number; items: DashboardAttentionItem[] }> {
    const flagged = `(s.sku_active AND (s.quantity = 0 OR (s.min_stock > 0 AND s.quantity < s.min_stock)))`;
    const rows = (await this.db.pool.query(
      `WITH ${AVG_COST}, ${STOCK}
       SELECT s.sku_id AS "skuId", s.sku_code AS "skuCode", s.sku_name AS "skuName", s.warehouse_id AS "warehouseId", w.name AS "warehouseName",
              s.unit, s.quantity, s.min_stock AS "minStock",
              CASE WHEN s.quantity = 0 THEN '${AttentionStatus.Out}' ELSE '${AttentionStatus.Low}' END AS status,
              count(*) OVER ()::int AS total
       FROM stock s JOIN sasco.warehouses w ON w.id = s.warehouse_id
       WHERE ${flagged}
       ORDER BY s.quantity::float8 / NULLIF(s.min_stock, 0) NULLS FIRST, s.quantity, w.name, s.sku_code
       LIMIT ${ATTENTION_LIMIT}`,
      scope,
    )).rows as (DashboardAttentionItem & { total: number })[];
    return { total: rows[0]?.total ?? 0, items: rows.map(({ total: _total, ...item }) => item) };
  }
}
