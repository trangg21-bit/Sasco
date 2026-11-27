import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { SessionUser } from "../../admin/contracts";
import { Permission } from "../../admin/keys";
import { newEntityId } from "../../common/entities";
import { DatabaseService } from "../../database.service";
import {
  CameraListQuery,
  CreateCameraInput,
  UpdateCameraStreamInput,
} from "./dto/camera.dto";
import {
  CameraLiveStreamResult,
  CameraPlaybackResult,
  CameraView,
  GateCameraMapping,
} from "./entities/camera.entity";
import {
  CameraStreamType,
  DEFAULT_PLAYBACK_POST_SECONDS,
  DEFAULT_PLAYBACK_PRE_SECONDS,
} from "./cameras.keys";
import type { Response } from "express";
import { streamCameraMjpeg } from "./camera-streamer";

const SELECT_CAMERA = `SELECT
  c.id, c.warehouse_id AS "warehouseId", w.name AS "warehouseName",
  c.code, c.name, c.location_type AS "locationType",
  c.location_name AS "locationName",
  c.ip_address AS "ipAddress", c.port,
  c.username, (c.password IS NOT NULL AND c.password <> '') AS "hasPassword",
  c.rtsp_path AS "rtspPath",
  c.stream_type AS "streamType",
  c.stream_url AS "streamUrl", c.playback_support AS "playbackSupport",
  c.is_active AS "isActive", c.sort_order AS "sortOrder",
  gc.gate_name AS "gateName",
  c.metadata, c.created_at AS "createdAt", c.updated_at AS "updatedAt"
FROM sasco.cameras c
JOIN sasco.warehouses w ON w.id = c.warehouse_id
LEFT JOIN sasco.gate_cameras gc ON gc.camera_id = c.id AND gc.is_default = true`;

@Injectable()
export class CamerasService {
  constructor(private readonly db: DatabaseService) {}

  private checkWarehouseAccess(actor: SessionUser, warehouseId: string): void {
    if (
      actor.warehouseIds &&
      actor.warehouseIds.length > 0 &&
      !actor.warehouseIds.includes(warehouseId)
    ) {
      throw new ForbiddenException("Bạn không có quyền truy cập kho/cửa hàng này.");
    }
  }

  /** Lấy danh sách camera giám sát theo cửa hàng và vị trí */
  async listCameras(actor: SessionUser, query: CameraListQuery): Promise<CameraView[]> {
    const conditions: string[] = ["c.is_active = true"];
    const params: unknown[] = [];

    if (query.warehouseId) {
      this.checkWarehouseAccess(actor, query.warehouseId);
      params.push(query.warehouseId);
      conditions.push(`c.warehouse_id = $${params.length}`);
    } else if (actor.warehouseIds && actor.warehouseIds.length > 0) {
      params.push(actor.warehouseIds);
      conditions.push(`c.warehouse_id = ANY($${params.length})`);
    }

    if (query.locationType) {
      params.push(query.locationType);
      conditions.push(`c.location_type = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `${SELECT_CAMERA} ${whereClause} ORDER BY c.sort_order ASC, c.name ASC`;
    const res = await this.db.pool.query(sql, params);
    return res.rows;
  }

  /** Lấy chi tiết một camera */
  async getCameraById(actor: SessionUser, id: string): Promise<CameraView> {
    const res = await this.db.pool.query(`${SELECT_CAMERA} WHERE c.id = $1`, [id]);
    if (!res.rowCount || res.rowCount === 0) {
      throw new NotFoundException("Không tìm thấy camera giám sát.");
    }
    const cam = res.rows[0];
    this.checkWarehouseAccess(actor, cam.warehouseId);
    return cam;
  }

  /** Lấy thông tin luồng trực tiếp (Live Stream) an toàn */
  async getLiveStream(actor: SessionUser, id: string): Promise<CameraLiveStreamResult> {
    const cam = await this.getCameraById(actor, id);

    if (cam.streamType === CameraStreamType.Unconfigured || !cam.streamUrl) {
      return {
        cameraId: cam.id,
        code: cam.code,
        name: cam.name,
        locationType: cam.locationType,
        locationName: cam.locationName,
        streamType: CameraStreamType.Unconfigured,
        streamUrl: "",
        isConfigured: false,
        message: "Chưa cấu hình luồng camera thực tế (Đang chờ thông số VMS/RTSP từ TTPTPM).",
      };
    }

    return {
      cameraId: cam.id,
      code: cam.code,
      name: cam.name,
      locationType: cam.locationType,
      locationName: cam.locationName,
      streamType: cam.streamType,
      streamUrl: cam.streamUrl,
      isConfigured: true,
      message: cam.streamType === CameraStreamType.Sample
        ? "Đang phát video minh họa POC."
        : "Đang nhận luồng trực tiếp từ camera.",
    };
  }

  /** Lấy các camera được gán cho một cổng giám sát RFID cụ thể */
  async getCamerasForGate(
    actor: SessionUser,
    warehouseId: string,
    gateName: string,
  ): Promise<GateCameraMapping[]> {
    this.checkWarehouseAccess(actor, warehouseId);

    const res = await this.db.pool.query(
      `SELECT
        gc.id, gc.warehouse_id AS "warehouseId", gc.gate_name AS "gateName",
        gc.camera_id AS "cameraId", gc.is_default AS "isDefault",
        c.code, c.name, c.location_type AS "locationType",
        c.location_name AS "locationName", c.stream_type AS "streamType",
        c.stream_url AS "streamUrl", c.playback_support AS "playbackSupport"
       FROM sasco.gate_cameras gc
       JOIN sasco.cameras c ON c.id = gc.camera_id
       WHERE gc.warehouse_id = $1 AND gc.gate_name = $2 AND c.is_active = true
       ORDER BY gc.is_default DESC, c.sort_order ASC`,
      [warehouseId, gateName.trim()],
    );

    return res.rows.map((row) => ({
      id: row.id,
      warehouseId: row.warehouseId,
      gateName: row.gateName,
      cameraId: row.cameraId,
      isDefault: row.isDefault,
      camera: {
        id: row.cameraId,
        warehouseId: row.warehouseId,
        code: row.code,
        name: row.name,
        locationType: row.locationType,
        locationName: row.locationName,
        streamType: row.streamType,
        streamUrl: row.streamUrl,
        playbackSupport: row.playbackSupport,
        isActive: true,
        sortOrder: 0,
      },
    }));
  }

  /** Lấy video xem lại (Playback) theo thời điểm cảnh báo cổng */
  async getPlaybackForAlert(
    actor: SessionUser,
    alertId: string,
  ): Promise<CameraPlaybackResult> {
    const alertRes = await this.db.pool.query(
      `SELECT
        a.id, a.warehouse_id, a.gate_name, a.camera_id,
        a.last_read_at, a.playback_ref,
        c.id AS cam_id, c.name AS cam_name, c.playback_support, c.stream_type, c.stream_url
       FROM sasco.rfid_gate_alerts a
       LEFT JOIN sasco.cameras c ON c.id = a.camera_id
       WHERE a.id = $1`,
      [alertId],
    );

    if (!alertRes.rowCount || alertRes.rowCount === 0) {
      throw new NotFoundException("Không tìm thấy bản ghi cảnh báo.");
    }

    const alert = alertRes.rows[0];
    this.checkWarehouseAccess(actor, alert.warehouse_id);

    // Tính cửa sổ thời gian xem lại: -10s và +20s
    const eventTime = new Date(alert.last_read_at);
    const startAt = new Date(eventTime.getTime() - DEFAULT_PLAYBACK_PRE_SECONDS * 1000);
    const endAt = new Date(eventTime.getTime() + DEFAULT_PLAYBACK_POST_SECONDS * 1000);

    let cameraId = alert.cam_id;
    let cameraName = alert.cam_name;
    let playbackSupport = alert.playback_support;

    // Nếu cảnh báo chưa có camera_id trực tiếp, tìm camera mặc định của cổng
    if (!cameraId) {
      const gateCamRes = await this.db.pool.query(
        `SELECT c.id, c.name, c.playback_support, c.stream_type, c.stream_url
         FROM sasco.gate_cameras gc
         JOIN sasco.cameras c ON c.id = gc.camera_id
         WHERE gc.warehouse_id = $1 AND gc.gate_name = $2
         ORDER BY gc.is_default DESC
         LIMIT 1`,
        [alert.warehouse_id, alert.gate_name],
      );
      if (gateCamRes.rowCount && gateCamRes.rowCount > 0) {
        cameraId = gateCamRes.rows[0].id;
        cameraName = gateCamRes.rows[0].name;
        playbackSupport = gateCamRes.rows[0].playback_support;
      }
    }

    if (!cameraId) {
      return {
        cameraId: "",
        cameraName: "Chưa cấu hình camera cho cổng này",
        alertId,
        hasPlayback: false,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        message: "Cổng chưa được gắn camera giám sát nào.",
      };
    }

    // Kiểm tra camera có hỗ trợ nguồn xem lại từ NVR/VMS không
    if (!playbackSupport) {
      return {
        cameraId,
        cameraName: cameraName || "Camera cổng ra",
        alertId,
        hasPlayback: false,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        message: "Chưa có video lưu trữ từ NVR/VMS cho thời điểm này. Cần kết nối API xem lại của đầu ghi.",
      };
    }

    return {
      cameraId,
      cameraName: cameraName || "Camera cổng ra",
      alertId,
      hasPlayback: true,
      playbackUrl: alert.playback_ref || undefined,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      message: "Sẵn sàng phát lại video thời điểm xảy ra cảnh báo.",
    };
  }

  /** Tạo mới một camera trong cơ sở dữ liệu */
  async createCamera(
    actor: SessionUser,
    dto: CreateCameraInput,
  ): Promise<CameraView> {
    this.checkWarehouseAccess(actor, dto.warehouseId);
    if (!actor.permissions.includes(Permission.RfidWrite)) {
      throw new ForbiddenException("Bạn không có quyền thêm camera.");
    }

    const cleanCode = dto.code.trim().toUpperCase();
    const existing = await this.db.pool.query(
      `SELECT id FROM sasco.cameras WHERE code = $1`,
      [cleanCode],
    );
    if (existing.rowCount && existing.rowCount > 0) {
      throw new BadRequestException(`Mã camera ${cleanCode} đã tồn tại trong hệ thống.`);
    }

    const cleanIp = dto.ipAddress ? dto.ipAddress.trim() : null;
    const cleanPort = dto.port ?? 554;
    let streamType = dto.streamType ?? CameraStreamType.Unconfigured;
    let streamUrl = (dto.streamUrl || "").trim();

    if (cleanIp) {
      if (streamType === CameraStreamType.Unconfigured) {
        streamType = CameraStreamType.WebRTC;
      }
      if (!streamUrl) {
        streamUrl = `rtsp://${cleanIp}:${cleanPort}`;
      }
    }

    const cleanUsername = dto.username !== undefined ? (dto.username ? dto.username.trim() : null) : null;
    const cleanPassword = dto.password !== undefined ? (dto.password ? dto.password.trim() : null) : null;

    const id = newEntityId();
    await this.db.pool.query(
      `INSERT INTO sasco.cameras (
        id, warehouse_id, code, name, location_type, location_name,
        ip_address, port, username, password, rtsp_path, stream_type, stream_url, playback_support
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        id,
        dto.warehouseId,
        cleanCode,
        dto.name.trim(),
        dto.locationType,
        (dto.locationName || "").trim(),
        cleanIp,
        cleanPort,
        cleanUsername,
        cleanPassword,
        dto.rtspPath ? dto.rtspPath.trim() : null,
        streamType,
        streamUrl,
        dto.playbackSupport ?? false,
      ],
    );

    if (dto.gateName && dto.gateName.trim()) {
      await this.db.pool.query(
        `INSERT INTO sasco.gate_cameras (warehouse_id, gate_name, camera_id, is_default)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (warehouse_id, gate_name, camera_id)
         DO UPDATE SET is_default = true`,
        [dto.warehouseId, dto.gateName.trim(), id],
      );
    }

    return this.getCameraById(actor, id);
  }

  /** Xóa camera khỏi cơ sở dữ liệu */
  async deleteCamera(actor: SessionUser, id: string): Promise<void> {
    const cam = await this.getCameraById(actor, id);
    if (!actor.permissions.includes(Permission.RfidWrite)) {
      throw new ForbiddenException("Bạn không có quyền xóa camera.");
    }

    await this.db.pool.query(`DELETE FROM sasco.gate_cameras WHERE camera_id = $1`, [cam.id]);
    await this.db.pool.query(`UPDATE sasco.rfid_gate_alerts SET camera_id = NULL WHERE camera_id = $1`, [cam.id]);
    await this.db.pool.query(`DELETE FROM sasco.cameras WHERE id = $1`, [cam.id]);
  }

  /** Cập nhật cấu hình luồng stream và thông tin camera (Phục vụ thiết lập POC) */
  async updateCameraStream(
    actor: SessionUser,
    id: string,
    dto: UpdateCameraStreamInput,
  ): Promise<CameraView> {
    return this.updateCameraConfig(actor, id, dto);
  }

  async updateCameraConfig(
    actor: SessionUser,
    id: string,
    dto: UpdateCameraStreamInput,
  ): Promise<CameraView> {
    const cam = await this.getCameraById(actor, id);
    if (!actor.permissions.includes(Permission.RfidWrite)) {
      throw new ForbiddenException("Bạn không có quyền cấu hình camera.");
    }

    const cleanIp =
      dto.ipAddress !== undefined
        ? (dto.ipAddress && dto.ipAddress.trim() ? dto.ipAddress.trim() : null)
        : cam.ipAddress;
    const cleanPort = dto.port !== undefined && dto.port !== null ? dto.port : (cam.port ?? 554);

    let nextStreamType = dto.streamType !== undefined ? dto.streamType : cam.streamType;
    let nextStreamUrl = dto.streamUrl !== undefined ? dto.streamUrl.trim() : cam.streamUrl;

    if (cleanIp) {
      if (nextStreamType === CameraStreamType.Unconfigured) {
        nextStreamType = CameraStreamType.WebRTC;
      }
      if (!nextStreamUrl) {
        nextStreamUrl = `rtsp://${cleanIp}:${cleanPort}`;
      }
    } else if (cleanIp === null && dto.ipAddress !== undefined) {
      nextStreamType = CameraStreamType.Unconfigured;
      nextStreamUrl = "";
    }

    await this.db.pool.query(
      `UPDATE sasco.cameras
       SET name = COALESCE($1, name),
           location_type = COALESCE($2, location_type),
           location_name = COALESCE($3, location_name),
           ip_address = $4,
           port = $5,
           username = CASE WHEN $6::varchar IS NOT NULL THEN $6 ELSE username END,
           password = CASE WHEN $7::varchar IS NOT NULL AND $7::varchar <> '' THEN $7 ELSE password END,
           rtsp_path = $8,
           stream_type = $9,
           stream_url = $10,
           playback_support = COALESCE($11, playback_support),
           is_active = COALESCE($12, is_active),
           updated_at = now()
       WHERE id = $13`,
      [
        dto.name ? dto.name.trim() : null,
        dto.locationType ?? null,
        dto.locationName !== undefined ? dto.locationName.trim() : null,
        cleanIp,
        cleanPort,
        dto.username !== undefined ? (dto.username ? dto.username.trim() : null) : null,
        dto.password !== undefined ? (dto.password ? dto.password.trim() : null) : null,
        dto.rtspPath !== undefined ? (dto.rtspPath ? dto.rtspPath.trim() : "") : cam.rtspPath,
        nextStreamType,
        nextStreamUrl,
        dto.playbackSupport ?? null,
        dto.isActive ?? null,
        cam.id,
      ],
    );

    // Nếu có gán tên cổng giám sát
    if (dto.gateName && dto.gateName.trim()) {
      await this.db.pool.query(
        `INSERT INTO sasco.gate_cameras (warehouse_id, gate_name, camera_id, is_default)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (warehouse_id, gate_name, camera_id)
         DO UPDATE SET is_default = true`,
        [cam.warehouseId, dto.gateName.trim(), cam.id],
      );
    }

    return this.getCameraById(actor, id);
  }

  /** Chuyển tiếp luồng trực tiếp MJPEG từ camera IP về trình duyệt */
  async pipeCameraStream(id: string, res: Response): Promise<void> {
    const camRes = await this.db.pool.query(
      `SELECT id, ip_address, port, username, password FROM sasco.cameras WHERE id = $1`,
      [id],
    );
    if (!camRes.rowCount || camRes.rowCount === 0) {
      res.status(404).json({ message: "Không tìm thấy camera" });
      return;
    }
    const cam = camRes.rows[0];
    if (!cam.ip_address) {
      res.status(400).json({ message: "Camera chưa cấu hình địa chỉ IP" });
      return;
    }
    streamCameraMjpeg(
      cam.ip_address,
      cam.port || 80,
      cam.username || "",
      cam.password || "",
      res,
    );
  }
}
