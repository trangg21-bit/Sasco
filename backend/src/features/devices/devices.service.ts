import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DatabaseService } from "../../database.service";
import { PostgresError } from "../../admin/keys";
import {
  CreateDeviceInput,
  DeviceListQuery,
  DeviceView,
  UpdateDeviceInput,
} from "./dto/device.dto";

const SELECT_DEVICE = `
  SELECT
    d.id,
    d.code,
    d.name,
    d.type,
    d.connection_type AS "connectionType",
    d.warehouse_id AS "warehouseId",
    w.name AS "warehouseName",
    d.location_name AS "locationName",
    d.config,
    d.is_active AS "isActive",
    d.description,
    d.created_at AS "createdAt",
    d.updated_at AS "updatedAt"
  FROM sasco.devices d
  LEFT JOIN sasco.warehouses w ON w.id = d.warehouse_id
`;

@Injectable()
export class DevicesService {
  constructor(private readonly db: DatabaseService) {}

  async listDevices(query: DeviceListQuery): Promise<DeviceView[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.warehouseId) {
      params.push(query.warehouseId);
      conditions.push(`(d.warehouse_id = $${params.length} OR d.warehouse_id IS NULL)`);
    }

    if (query.type) {
      params.push(query.type);
      conditions.push(`d.type = $${params.length}`);
    }

    if (query.isActive !== undefined) {
      params.push(query.isActive);
      conditions.push(`d.is_active = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `${SELECT_DEVICE} ${where} ORDER BY d.created_at ASC`;
    const res = await this.db.pool.query<DeviceView>(sql, params);
    return res.rows;
  }

  async getDevice(id: string): Promise<DeviceView> {
    const sql = `${SELECT_DEVICE} WHERE d.id = $1`;
    const res = await this.db.pool.query<DeviceView>(sql, [id]);
    if (res.rows.length === 0) {
      throw new NotFoundException(`Không tìm thấy thiết bị với ID ${id}`);
    }
    return res.rows[0]!;
  }

  async createDevice(input: CreateDeviceInput): Promise<DeviceView> {
    try {
      const sql = `
        INSERT INTO sasco.devices (
          code, name, type, connection_type, warehouse_id, location_name, config, description, is_active
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9
        )
        RETURNING id
      `;
      const res = await this.db.pool.query<{ id: string }>(sql, [
        input.code,
        input.name,
        input.type,
        input.connectionType,
        input.warehouseId ?? null,
        input.locationName ?? "",
        JSON.stringify(input.config ?? {}),
        input.description ?? "",
        input.isActive ?? true,
      ]);
      return await this.getDevice(res.rows[0]!.id);
    } catch (err: unknown) {
      const error = err as { code?: string };
      if (error?.code === PostgresError.Unique) {
        throw new BadRequestException(`Mã thiết bị '${input.code}' đã tồn tại.`);
      }
      throw err;
    }
  }

  async updateDevice(id: string, input: UpdateDeviceInput): Promise<DeviceView> {
    await this.getDevice(id);

    const updates: string[] = [];
    const params: unknown[] = [id];

    if (input.code !== undefined) {
      params.push(input.code);
      updates.push(`code = $${params.length}`);
    }
    if (input.name !== undefined) {
      params.push(input.name);
      updates.push(`name = $${params.length}`);
    }
    if (input.type !== undefined) {
      params.push(input.type);
      updates.push(`type = $${params.length}`);
    }
    if (input.connectionType !== undefined) {
      params.push(input.connectionType);
      updates.push(`connection_type = $${params.length}`);
    }
    if (input.warehouseId !== undefined) {
      params.push(input.warehouseId);
      updates.push(`warehouse_id = $${params.length}`);
    }
    if (input.locationName !== undefined) {
      params.push(input.locationName);
      updates.push(`location_name = $${params.length}`);
    }
    if (input.config !== undefined) {
      params.push(JSON.stringify(input.config));
      updates.push(`config = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      updates.push(`description = $${params.length}`);
    }
    if (input.isActive !== undefined) {
      params.push(input.isActive);
      updates.push(`is_active = $${params.length}`);
    }

    if (updates.length > 0) {
      updates.push("updated_at = now()");
      try {
        const sql = `UPDATE sasco.devices SET ${updates.join(", ")} WHERE id = $1`;
        await this.db.pool.query(sql, params);
      } catch (err: unknown) {
        const error = err as { code?: string };
        if (error?.code === PostgresError.Unique) {
          throw new BadRequestException(`Mã thiết bị đã tồn tại.`);
        }
        throw err;
      }
    }

    return await this.getDevice(id);
  }

  async deleteDevice(id: string): Promise<{ success: boolean; id: string }> {
    await this.getDevice(id);
    await this.db.pool.query("DELETE FROM sasco.devices WHERE id = $1", [id]);
    return { success: true, id };
  }
}
