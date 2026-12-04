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
  GateSnapshotQuery,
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

    // 1.5 Tìm thông tin camera giám sát gán với cổng này
    let gateCamera: { id: string; code: string; name: string } | null = null;
    const camRes = await this.db.pool.query(
      `SELECT c.id, c.code, c.name
       FROM sasco.gate_cameras gc
       JOIN sasco.cameras c ON c.id = gc.camera_id
       WHERE gc.warehouse_id = $1 AND gc.gate_name = $2
       ORDER BY gc.is_default DESC, c.sort_order ASC
       LIMIT 1`,
      [input.warehouseId, input.gateName],
    );
    if (camRes.rowCount && camRes.rowCount > 0) {
      gateCamera = camRes.rows[0];
    }

    const nowIso = new Date().toISOString();
    let snapshotUrl = `/api/rfid-gate/snapshot?epc=${encodeURIComponent(cleanEpc)}&warehouseId=${encodeURIComponent(input.warehouseId)}&gateName=${encodeURIComponent(input.gateName)}&status=${encodeURIComponent(status)}&time=${encodeURIComponent(nowIso)}`;
    if (gateCamera) {
      snapshotUrl += `&cameraId=${gateCamera.id}`;
    }

    // 2. Nếu là hàng chưa thanh toán thuộc cửa hàng, tạo hoặc cập nhật Gate Alert có debounce 30s
    if (status === RfidGateStatus.Unpaid) {
      alertView = await this.recordUnpaidAlert(actor, input, tagRow, gateCamera ? gateCamera.id : null, snapshotUrl);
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
      snapshotUrl,
      cameraName: gateCamera ? gateCamera.name : "Camera Cổng chính",
      cameraId: gateCamera ? gateCamera.id : null,
    };
  }

  /** Ghi nhận hoặc tăng số lần đọc của cảnh báo vi phạm cổng (debounce 30 giây) */
  private async recordUnpaidAlert(
    actor: SessionUser,
    input: VerifyGateEpcInput,
    tagRow: { id: string; skuId: string } | null,
    defaultCameraId: string | null = null,
    snapshotUrl: string | null = null,
  ): Promise<RfidGateAlertView> {
    const cleanEpc = input.epc.trim().toUpperCase();

    // Cảnh báo đã xử lý giữ nguyên lịch sử, kể cả khi cùng EPC được đọc lại ngay.
    const existing = await this.db.pool.query(
      `SELECT id FROM sasco.rfid_gate_alerts
       WHERE warehouse_id = $1 AND gate_name = $2 AND epc = $3
         AND resolution_status <> $5
         AND (last_read_at >= now() - ($4 || ' seconds')::interval OR resolution_status = $6)
       ORDER BY last_read_at DESC
       LIMIT 1`,
      [input.warehouseId, input.gateName, cleanEpc, RFID_GATE_DEBOUNCE_SECONDS, RfidGateResolutionStatus.Resolved, RfidGateResolutionStatus.Open],
    );

    let alertId: string;

    // Nếu chưa có camera truyền vào, tìm camera mặc định của cổng giám sát
    if (!defaultCameraId) {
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
    }

    if (existing.rowCount && existing.rowCount > 0) {
      alertId = existing.rows[0].id;
      await this.db.pool.query(
        `UPDATE sasco.rfid_gate_alerts
         SET read_count = read_count + 1,
             last_read_at = now(),
             raw_frame = COALESCE($2, raw_frame),
             camera_id = COALESCE(camera_id, $4),
             snapshot_url = COALESCE($5, snapshot_url),
             updated_at = now(),
             updated_by = $3
         WHERE id = $1`,
        [alertId, input.rawFrame ?? null, actor.id, defaultCameraId, snapshotUrl],
      );
    } else {
      alertId = newEntityId();
      await this.db.pool.query(
        `INSERT INTO sasco.rfid_gate_alerts (
          id, warehouse_id, gate_name, epc, tag_id, sku_id,
          status, alert_level, read_count, first_read_at, last_read_at,
          resolution_status, raw_frame, camera_id, snapshot_url, created_by, updated_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, 1, now(), now(),
          $9, $10, $11, $12, $13, $13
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
          snapshotUrl,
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

  /**
   * Tạo ảnh SVG snapshot mô phỏng camera giám sát thời điểm quét thẻ RFID
   */
  async generateSnapshotSvg(query: GateSnapshotQuery): Promise<string> {
    const cleanEpc = query.epc ? query.epc.trim().toUpperCase() : "";
    let cameraName = "Camera Cổng giám sát";
    let cameraCode = "CAM-01";
    let locationName = "SASCO DUTY FREE";
    let productName = "Chưa định danh SKU";
    let skuCode = "";

    if (query.cameraId) {
      const camRes = await this.db.pool.query(
        `SELECT code, name FROM sasco.cameras WHERE id = $1`,
        [query.cameraId],
      );
      if (camRes.rowCount && camRes.rowCount > 0) {
        cameraCode = camRes.rows[0].code;
        cameraName = camRes.rows[0].name;
      }
    }

    if (query.warehouseId) {
      const whRes = await this.db.pool.query(
        `SELECT name FROM sasco.warehouses WHERE id = $1`,
        [query.warehouseId],
      );
      if (whRes.rowCount && whRes.rowCount > 0) {
        locationName = whRes.rows[0].name;
      }
    }

    if (cleanEpc) {
      const tagRes = await this.db.pool.query(
        `SELECT k.code AS "skuCode", k.name AS "skuName", pr.name AS "productName"
         FROM sasco.rfid_tags t
         LEFT JOIN sasco.skus k ON k.id = t.sku_id
         LEFT JOIN sasco.products pr ON pr.id = k.product_id
         WHERE t.epc = $1
         LIMIT 1`,
        [cleanEpc],
      );
      if (tagRes.rowCount && tagRes.rowCount > 0) {
        if (tagRes.rows[0].skuCode) {
          skuCode = tagRes.rows[0].skuCode;
        }
        if (tagRes.rows[0].productName) {
          productName = tagRes.rows[0].productName;
        } else if (tagRes.rows[0].skuName) {
          productName = tagRes.rows[0].skuName;
        }
      }
    }

    const gateText = query.gateName ? query.gateName : "Cổng chính";
    const statusText = query.status ? query.status.toLowerCase() : "unknown";

    // Phân loại màu sắc & nhãn trạng thái
    let statusLabel = "TEM NGOÀI HỆ THỐNG";
    let statusColor = "#64748b";
    let statusBg = "rgba(100, 116, 139, 0.25)";
    let statusBorder = "#94a3b8";

    if (statusText === RfidGateStatus.Unpaid) {
      statusLabel = "VI PHẠM: CHƯA THANH TOÁN";
      statusColor = "#ef4444";
      statusBg = "rgba(239, 68, 68, 0.28)";
      statusBorder = "#f87171";
    } else if (statusText === RfidGateStatus.Paid) {
      statusLabel = "HỢP LỆ: ĐÃ THANH TOÁN";
      statusColor = "#10b981";
      statusBg = "rgba(16, 185, 129, 0.25)";
      statusBorder = "#34d399";
    } else if (statusText === RfidGateStatus.OtherStore) {
      statusLabel = "CẢNH BÁO: TEM KHO KHÁC";
      statusColor = "#f59e0b";
      statusBg = "rgba(245, 158, 11, 0.25)";
      statusBorder = "#fbbf24";
    }

    const recordDate = query.time ? new Date(query.time) : new Date();
    const timeFormatted = recordDate.toISOString().replace("T", " ").replace("Z", "");

    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="cctvGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0a101d"/>
      <stop offset="50%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#050914"/>
    </linearGradient>
    <pattern id="scanlines" width="100" height="4" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="100" y2="0" stroke="#000" stroke-width="1.2" opacity="0.35"/>
    </pattern>
    <radialGradient id="vignette" cx="50%" cy="50%" r="65%">
      <stop offset="60%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.75"/>
    </radialGradient>
    <filter id="glow">
      <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
      <feMerge>
        <feMergeNode in="coloredBlur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <rect width="1280" height="720" fill="url(#cctvGrad)"/>

  <!-- Kiến trúc phối cảnh CCTV Cổng kiểm soát -->
  <polygon points="0,0 1280,0 1060,180 220,180" fill="#141e33" opacity="0.5"/>
  <line x1="380" y1="70" x2="900" y2="70" stroke="#38bdf8" stroke-width="3" opacity="0.3"/>
  <line x1="430" y1="120" x2="850" y2="120" stroke="#38bdf8" stroke-width="2" opacity="0.25"/>

  <!-- Sàn nhà & vạch dẫn hướng lối ra -->
  <polygon points="220,540 1060,540 1280,720 0,720" fill="#0d1527" opacity="0.7"/>
  <line x1="420" y1="540" x2="280" y2="720" stroke="#334155" stroke-width="2" stroke-dasharray="10 10"/>
  <line x1="860" y1="540" x2="1000" y2="720" stroke="#334155" stroke-width="2" stroke-dasharray="10 10"/>

  <!-- Cột ăng-ten RFID Trái -->
  <rect x="250" y="220" width="45" height="340" rx="8" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <rect x="260" y="240" width="25" height="180" rx="4" fill="#0284c7" opacity="0.4"/>
  <circle cx="272" cy="460" r="5" fill="#10b981" filter="url(#glow)"/>
  <text x="272" y="500" fill="#94a3b8" font-family="monospace" font-size="10" text-anchor="middle">ANT-1</text>

  <!-- Cột ăng-ten RFID Phải -->
  <rect x="985" y="220" width="45" height="340" rx="8" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <rect x="995" y="240" width="25" height="180" rx="4" fill="#0284c7" opacity="0.4"/>
  <circle cx="1007" cy="460" r="5" fill="#10b981" filter="url(#glow)"/>
  <text x="1007" y="500" fill="#94a3b8" font-family="monospace" font-size="10" text-anchor="middle">ANT-2</text>

  <!-- Khu vực quét nhận diện RFID Reticle Bounding Box -->
  <g transform="translate(430, 240)">
    <rect width="420" height="280" rx="6" fill="${statusBg}" stroke="${statusBorder}" stroke-width="2" stroke-dasharray="8 6"/>

    <path d="M -8 24 L -8 -8 L 24 -8" stroke="${statusColor}" stroke-width="4" fill="none"/>
    <path d="M 428 24 L 428 -8 L 396 -8" stroke="${statusColor}" stroke-width="4" fill="none"/>
    <path d="M -8 256 L -8 288 L 24 288" stroke="${statusColor}" stroke-width="4" fill="none"/>
    <path d="M 428 256 L 428 288 L 396 288" stroke="${statusColor}" stroke-width="4" fill="none"/>

    <circle cx="210" cy="140" r="32" stroke="${statusColor}" stroke-width="1.5" fill="none" opacity="0.6"/>
    <circle cx="210" cy="140" r="4" fill="${statusColor}"/>
    <line x1="210" y1="95" x2="210" y2="185" stroke="${statusColor}" stroke-width="1" stroke-dasharray="3 3"/>
    <line x1="165" y1="140" x2="255" y2="140" stroke="${statusColor}" stroke-width="1" stroke-dasharray="3 3"/>

    <rect x="15" y="15" width="390" height="42" rx="4" fill="#0b1324" opacity="0.9" stroke="${statusBorder}" stroke-width="1"/>
    <circle cx="35" cy="36" r="6" fill="${statusColor}" filter="url(#glow)"/>
    <text x="50" y="41" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="14">${esc(statusLabel)}</text>

    <rect x="15" y="205" width="390" height="60" rx="4" fill="#0b1324" opacity="0.92" stroke="#334155" stroke-width="1"/>
    <text x="25" y="226" fill="#38bdf8" font-family="'Consolas', 'Courier New', monospace" font-size="13" font-weight="bold">EPC: ${esc(cleanEpc ? cleanEpc : "NO-TAG-READ")}</text>
    <text x="25" y="248" fill="#e2e8f0" font-family="system-ui, -apple-system, sans-serif" font-size="12">${esc(skuCode ? `${skuCode} - ${productName}` : productName)}</text>
  </g>

  <rect width="1280" height="720" fill="url(#scanlines)" pointer-events="none"/>
  <rect width="1280" height="720" fill="url(#vignette)" pointer-events="none"/>

  <!-- Top-Left OSD -->
  <g transform="translate(36, 44)">
    <circle cx="8" cy="8" r="7" fill="#ef4444" filter="url(#glow)"/>
    <text x="24" y="13" fill="#ef4444" font-family="'Consolas', 'Courier New', monospace" font-size="15" font-weight="bold">● REC [LIVE SNAPSHOT]</text>
    <text x="0" y="38" fill="#f8fafc" font-family="'Consolas', 'Courier New', monospace" font-size="18" font-weight="bold">${esc(cameraCode)} - ${esc(cameraName.toUpperCase())}</text>
    <text x="0" y="58" fill="#94a3b8" font-family="'Consolas', 'Courier New', monospace" font-size="13">${esc(locationName.toUpperCase())} | ${esc(gateText.toUpperCase())}</text>
  </g>

  <!-- Top-Right OSD -->
  <g transform="translate(1244, 44)" text-anchor="end">
    <text x="0" y="14" fill="#f8fafc" font-family="'Consolas', 'Courier New', monospace" font-size="20" font-weight="bold">${esc(timeFormatted)}</text>
    <text x="0" y="38" fill="#38bdf8" font-family="'Consolas', 'Courier New', monospace" font-size="13">FPS: 25.00 | CH-01 | PROTOCOL: RTSP/H.265</text>
    <text x="0" y="58" fill="#94a3b8" font-family="'Consolas', 'Courier New', monospace" font-size="12">1920x1080@60Hz CCTV NVR ENGINE</text>
  </g>

  <!-- Bottom-Left OSD -->
  <g transform="translate(36, 680)">
    <text x="0" y="0" fill="#64748b" font-family="'Consolas', 'Courier New', monospace" font-size="12">SASCO SECURITY SURVEILLANCE &amp; LOSS PREVENTION SYSTEM</text>
    <text x="0" y="18" fill="#38bdf8" font-family="'Consolas', 'Courier New', monospace" font-size="12">TRIGGER: CARINA UHF RFID GATE SENSOR EVENT</text>
  </g>

  <!-- Bottom-Right OSD -->
  <g transform="translate(1244, 680)" text-anchor="end">
    <text x="0" y="0" fill="#94a3b8" font-family="'Consolas', 'Courier New', monospace" font-size="13">EVIDENCE HASH: ${esc(cleanEpc.slice(0, 16))}</text>
    <text x="0" y="18" fill="#475569" font-family="'Consolas', 'Courier New', monospace" font-size="11">OFFICIAL SASCO SURVEILLANCE RECORD - CONFIDENTIAL</text>
  </g>
</svg>`;
  }
}
