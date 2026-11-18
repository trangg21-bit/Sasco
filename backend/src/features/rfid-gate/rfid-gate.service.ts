import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { SessionUser } from "../../admin/contracts";
import { Permission } from "../../admin/keys";
import { newEntityId } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { RfidStatus } from "../rfid/entities/rfid-tag.entity";
import {
  GateAlertListQuery,
  ResolveGateAlertInput,
  VerifyGateEpcInput,
} from "./dto/rfid-gate.dto";
import {
  RfidGateAlertView,
  VerifyGateEpcResult,
} from "./entities/rfid-gate.entity";
import {
  RFID_GATE_DEBOUNCE_SECONDS,
  RfidGateAlertLevel,
  RfidGateResolutionAction,
  RfidGateResolutionStatus,
  RfidGateStatus,
} from "./rfid-gate.keys";

const SELECT_ALERT = `SELECT
  a.id, a.warehouse_id AS "warehouseId", w.name AS "warehouseName",
  a.gate_name AS "gateName", a.epc, a.tag_id AS "tagId",
  a.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName",
  pr.name AS "productName", pr.unit,
  a.status, a.alert_level AS "alertLevel", a.read_count AS "readCount",
  a.first_read_at AS "firstReadAt", a.last_read_at AS "lastReadAt",
  a.resolution_status AS "resolutionStatus",
  a.resolved_at AS "resolvedAt", a.resolved_by AS "resolvedBy",
  u.name AS "resolvedByName",
  a.resolution_action AS "resolutionAction", a.resolution_note AS "resolutionNote",
  a.raw_frame AS "rawFrame",
  a.camera_id AS "cameraId", c.name AS "cameraName", c.code AS "cameraCode",
  a.playback_ref AS "playbackRef", a.snapshot_url AS "snapshotUrl",
  a.created_at AS "createdAt", a.updated_at AS "updatedAt"
FROM sasco.rfid_gate_alerts a
JOIN sasco.warehouses w ON w.id = a.warehouse_id
LEFT JOIN sasco.skus k ON k.id = a.sku_id
LEFT JOIN sasco.products pr ON pr.id = k.product_id
LEFT JOIN sasco.users u ON u.id = a.resolved_by
LEFT JOIN sasco.cameras c ON c.id = a.camera_id`;

const SORTABLE_ALERT = {
  epc: "a.epc",
  gateName: "a.gate_name",
  status: "a.status",
  resolutionStatus: "a.resolution_status",
  readCount: "a.read_count",
  lastReadAt: "a.last_read_at",
  firstReadAt: "a.first_read_at",
  createdAt: "a.created_at",
};

@Injectable()
export class RfidGateService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Đối chiếu thẻ RFID qua cổng giám sát:
   * Quy tắc POC:
   * 1. EPC thuộc cửa hàng đang giám sát, chưa thanh toán (in_stock/created) -> Cảnh báo
   * 2. EPC đã thanh toán (sold) -> Không báo động
   * 3. EPC không thuộc cửa hàng (tem lạ / kho khác) -> Không báo động, ghi nhận nhật ký
   * 4. Debounce: Đọc lặp cùng EPC tại cùng cổng trong 30s gộp số lượt đọc, không sinh nhiều cảnh báo
   */
  async verify(
    actor: SessionUser,
    input: VerifyGateEpcInput,
  ): Promise<VerifyGateEpcResult> {
    if (!actor.warehouseIds.includes(input.warehouseId)) {
      throw new ForbiddenException("Bạn không được gán vào kho/cửa hàng này.");
    }

    const cleanEpc = input.epc.trim().toUpperCase();

    // 1. Tra cứu thông tin thẻ trong kho dữ liệu
    const tagRes = await this.db.pool.query(
      `SELECT t.id, t.epc, t.sku_id AS "skuId", t.status, t.warehouse_id AS "warehouseId",
              w.name AS "warehouseName",
              k.code AS "skuCode", k.name AS "skuName",
              pr.name AS "productName", pr.unit
       FROM sasco.rfid_tags t
       LEFT JOIN sasco.warehouses w ON w.id = t.warehouse_id
       LEFT JOIN sasco.skus k ON k.id = t.sku_id
       LEFT JOIN sasco.products pr ON pr.id = k.product_id
       WHERE t.epc = $1
       LIMIT 1`,
      [cleanEpc],
    );

    let status: RfidGateStatus;
    let alertLevel: RfidGateAlertLevel;
    let shouldAlarm: boolean;
    let message: string;

    const tagRow = tagRes.rowCount ? tagRes.rows[0] : null;

    if (!tagRow) {
      // Tem không tồn tại trong hệ thống SASCO
      status = RfidGateStatus.Unknown;
      alertLevel = RfidGateAlertLevel.Info;
      shouldAlarm = false;
      message = "Tem lạ / ngoài hệ thống SASCO - Không báo động.";
    } else if (tagRow.status === RfidStatus.Sold) {
      // Tem đã thanh toán
      status = RfidGateStatus.Paid;
      alertLevel = RfidGateAlertLevel.Normal;
      shouldAlarm = false;
      message = "Hàng đã thanh toán hợp lệ - Không báo động.";
    } else if (tagRow.warehouseId && tagRow.warehouseId !== input.warehouseId) {
      // Tem thuộc kho hoặc cửa hàng khác
      status = RfidGateStatus.OtherStore;
      alertLevel = RfidGateAlertLevel.Info;
      shouldAlarm = false;
      message = `Hàng thuộc ${tagRow.warehouseName} - Không thuộc cửa hàng đang giám sát.`;
    } else {
      // Tem thuộc cửa hàng đang giám sát và chưa thanh toán (in_stock, created, lost...)
      status = RfidGateStatus.Unpaid;
      alertLevel = RfidGateAlertLevel.Warning;
      shouldAlarm = true;
      const itemName = tagRow.productName || tagRow.skuName || cleanEpc;
      message = `CẢNH BÁO: Hàng chưa thanh toán (${itemName})!`;
    }

    let alertView: RfidGateAlertView | null = null;

    // 2. Nếu là hàng chưa thanh toán thuộc cửa hàng, tạo hoặc cập nhật Gate Alert có debounce 30s
    if (status === RfidGateStatus.Unpaid) {
      alertView = await this.recordUnpaidAlert(actor, input, tagRow);
    }

    return {
      epc: cleanEpc,
      status,
      alertLevel,
      shouldAlarm,
      message,
      tag: tagRow
        ? {
            id: tagRow.id,
            skuId: tagRow.skuId,
            skuCode: tagRow.skuCode,
            skuName: tagRow.skuName,
            productName: tagRow.productName,
            unit: tagRow.unit,
            status: tagRow.status,
            warehouseId: tagRow.warehouseId,
            warehouseName: tagRow.warehouseName,
          }
        : null,
      alert: alertView,
    };
  }

  /** Ghi nhận hoặc tăng số lần đọc của cảnh báo vi phạm cổng (debounce 30 giây) */
  private async recordUnpaidAlert(
    actor: SessionUser,
    input: VerifyGateEpcInput,
    tagRow: { id: string; skuId: string } | null,
  ): Promise<RfidGateAlertView> {
    const cleanEpc = input.epc.trim().toUpperCase();

    // Tìm cảnh báo mở gần nhất trong vòng debounce seconds
    const existing = await this.db.pool.query(
      `SELECT id FROM sasco.rfid_gate_alerts
       WHERE warehouse_id = $1 AND gate_name = $2 AND epc = $3
         AND (last_read_at >= now() - ($4 || ' seconds')::interval OR resolution_status = 'open')
       ORDER BY last_read_at DESC
       LIMIT 1`,
      [input.warehouseId, input.gateName, cleanEpc, RFID_GATE_DEBOUNCE_SECONDS],
    );

    let alertId: string;

    // Tìm camera mặc định của cổng giám sát
    let defaultCameraId: string | null = null;
    const camRes = await this.db.pool.query(
      `SELECT camera_id FROM sasco.gate_cameras
       WHERE warehouse_id = $1 AND gate_name = $2
       ORDER BY is_default DESC, created_at ASC
       LIMIT 1`,
      [input.warehouseId, input.gateName],
    );
    if (camRes.rowCount && camRes.rowCount > 0) {
      defaultCameraId = camRes.rows[0].camera_id;
    }

    if (existing.rowCount && existing.rowCount > 0) {
      alertId = existing.rows[0].id;
      await this.db.pool.query(
        `UPDATE sasco.rfid_gate_alerts
         SET read_count = read_count + 1,
             last_read_at = now(),
             raw_frame = COALESCE($2, raw_frame),
             camera_id = COALESCE(camera_id, $4),
             updated_at = now(),
             updated_by = $3
         WHERE id = $1`,
        [alertId, input.rawFrame ?? null, actor.id, defaultCameraId],
      );
    } else {
      alertId = newEntityId();
      await this.db.pool.query(
        `INSERT INTO sasco.rfid_gate_alerts (
          id, warehouse_id, gate_name, epc, tag_id, sku_id,
          status, alert_level, read_count, first_read_at, last_read_at,
          resolution_status, raw_frame, camera_id, created_by, updated_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, 1, now(), now(),
          $9, $10, $11, $12, $12
        )`,
        [
          alertId,
          input.warehouseId,
          input.gateName,
          cleanEpc,
          tagRow?.id ?? null,
          tagRow?.skuId ?? null,
          RfidGateStatus.Unpaid,
          RfidGateAlertLevel.Warning,
          RfidGateResolutionStatus.Open,
          input.rawFrame ?? null,
          defaultCameraId,
          actor.id,
        ],
      );
    }

    const res = await this.db.pool.query(
      `${SELECT_ALERT} WHERE a.id = $1`,
      [alertId],
    );
    return res.rows[0];
  }

  /** Danh sách lịch sử cảnh báo cổng (có phân trang, tìm kiếm, lọc) */
  async listAlerts(
    actor: SessionUser,
    query: GateAlertListQuery,
  ): Promise<Page<RfidGateAlertView>> {
    const values: unknown[] = [actor.warehouseIds];
    const where = [`a.warehouse_id = ANY($1::uuid[])`];

    const add = (sql: string, val: unknown) => {
      values.push(val);
      where.push(sql.replace("?", `$${values.length}`));
    };

    if (query.warehouseId) add("a.warehouse_id = ?", query.warehouseId);
    if (query.gateName) add("a.gate_name ILIKE ?", likeContains(query.gateName));
    if (query.status) add("a.status = ?", query.status);
    if (query.resolutionStatus) add("a.resolution_status = ?", query.resolutionStatus);
    if (query.fromDate) add("a.last_read_at >= ?", new Date(query.fromDate));
    if (query.toDate) add("a.last_read_at <= ?", new Date(query.toDate));
    if (query.q) {
      values.push(likeContains(query.q));
      const p = values.length;
      where.push(`(a.epc ILIKE $${p} OR k.code ILIKE $${p} OR k.name ILIKE $${p} OR pr.name ILIKE $${p})`);
    }

    const clause = where.join(" AND ");
    const total = Number(
      (await this.db.pool.query(
        `SELECT count(*) FROM sasco.rfid_gate_alerts a
         LEFT JOIN sasco.skus k ON k.id = a.sku_id
         LEFT JOIN sasco.products pr ON pr.id = k.product_id
         WHERE ${clause}`,
        values,
      )).rows[0].count,
    );

    const rows = (await this.db.pool.query(
      `${SELECT_ALERT} WHERE ${clause}
       ORDER BY ${orderBy(query.sorting, SORTABLE_ALERT, "a.last_read_at DESC")}, a.id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as RfidGateAlertView[];

    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  /** Tiếp nhận hoặc đóng cảnh báo cổng */
  async resolveAlert(
    actor: SessionUser,
    id: string,
    input: ResolveGateAlertInput,
  ): Promise<RfidGateAlertView> {
    const existing = await this.db.pool.query(
      `SELECT warehouse_id FROM sasco.rfid_gate_alerts WHERE id = $1`,
      [id],
    );
    if (!existing.rowCount) {
      throw new NotFoundException("Không tìm thấy cảnh báo cổng.");
    }
    const warehouseId = existing.rows[0].warehouse_id;
    if (!actor.warehouseIds.includes(warehouseId)) {
      throw new ForbiddenException("Bạn không được gán vào kho/cửa hàng của cảnh báo này.");
    }

    await this.db.pool.query(
      `UPDATE sasco.rfid_gate_alerts
       SET resolution_status = $2,
           resolved_at = now(),
           resolved_by = $3,
           resolution_action = COALESCE($4, resolution_action),
           resolution_note = COALESCE($5, resolution_note),
           updated_at = now(),
           updated_by = $3
       WHERE id = $1`,
      [
        id,
        input.resolutionStatus,
        actor.id,
        input.resolutionAction ?? null,
        input.resolutionNote ?? "",
      ],
    );

    const updated = await this.db.pool.query(
      `${SELECT_ALERT} WHERE a.id = $1`,
      [id],
    );
    return updated.rows[0];
  }

  /**
   * Tra cứu bằng chứng cảnh báo cổng theo mã EPC (phục vụ KB6 - giải trình sai lệch kiểm kê ca)
   */
  async getEvidenceByEpc(
    actor: SessionUser,
    epc: string,
    warehouseId?: string,
  ): Promise<RfidGateAlertView[]> {
    const cleanEpc = epc.trim().toUpperCase();
    const values: unknown[] = [actor.warehouseIds, cleanEpc];
    let sql = `${SELECT_ALERT} WHERE a.warehouse_id = ANY($1::uuid[]) AND a.epc = $2`;
    if (warehouseId) {
      values.push(warehouseId);
      sql += ` AND a.warehouse_id = $3`;
    }
    sql += ` ORDER BY a.last_read_at DESC LIMIT 20`;
    const res = await this.db.pool.query(sql, values);
    return res.rows;
  }
}
