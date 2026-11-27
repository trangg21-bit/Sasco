import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PoolClient } from "pg";
import { DatabaseService } from "../database.service";
import { hashPassword } from "./auth.service";
import { GroupInput, permissionCatalog, SessionUser, ShiftInput, UserInput, WarehouseInput } from "./contracts";
import { Permission, PostgresError } from "./keys";

export const RESET_PRESERVED_TABLES = new Set([
  "schema_migrations",
  "sessions",
  "users",
  "groups",
  "user_groups",
  "shifts",
  "warehouses",
  "user_warehouses",
  "warehouse_areas",
  "product_types",
  "product_groups",
  "product_group_units",
  "units",
  "cameras",
  "gate_cameras",
]);

@Injectable()
export class AdminService {
  constructor(private readonly db: DatabaseService) {}

  async data(actor: SessionUser) {
    const can = (...keys: string[]) => keys.some(key => actor.permissions.includes(key));
    if (!can(...permissionCatalog.map(p => p.key))) throw new ForbiddenException("Bạn chưa được cấp quyền quản trị.");
    const users = can(Permission.UsersRead, Permission.UsersWrite, Permission.GroupsWrite, Permission.WarehousesWrite)
      ? (await this.db.pool.query(`SELECT u.id,u.name,u.email,u.active,u.shift_id AS "shiftId",u.last_login AS "lastLogin",
          ARRAY(SELECT group_id FROM sasco.user_groups WHERE user_id=u.id ORDER BY group_id) AS "groupIds",
          ARRAY(SELECT warehouse_id FROM sasco.user_warehouses WHERE user_id=u.id ORDER BY warehouse_id) AS "warehouseIds"
          FROM sasco.users u ORDER BY u.created_at DESC`)).rows : [];
    const groups = can(Permission.GroupsRead, Permission.GroupsWrite, Permission.UsersWrite, Permission.UsersRead)
      ? (await this.db.pool.query(`SELECT g.id,g.name,g.description,g.permissions,g.system,
          ARRAY(SELECT user_id FROM sasco.user_groups WHERE group_id=g.id ORDER BY user_id) AS "userIds"
          FROM sasco.groups g ORDER BY g.system DESC,g.name`)).rows : [];
    const shifts = can(Permission.ShiftsRead, Permission.ShiftsWrite, Permission.UsersWrite, Permission.UsersRead)
      ? (await this.db.pool.query(`SELECT id,code,name,start_time AS "startTime",end_time AS "endTime",description FROM sasco.shifts ORDER BY code`)).rows : [];
    const warehouses = can(Permission.WarehousesRead, Permission.WarehousesWrite, Permission.UsersWrite, Permission.UsersRead)
      ? (await this.db.pool.query(`SELECT w.id,w.code,w.name,w.type,w.address,w.active,
          w.airport,w.terminal,w.customs_code AS "customsCode",w.capacity,w.operating_hours AS "operatingHours",
          w.manager_id AS "managerId",w.phone,w.email,w.description,
          ARRAY(SELECT user_id FROM sasco.user_warehouses WHERE warehouse_id=w.id ORDER BY user_id) AS "userIds"
          FROM sasco.warehouses w ORDER BY w.code`)).rows : [];
    const hasAreas = (await this.db.pool.query("SELECT to_regclass('sasco.warehouse_areas') IS NOT NULL AS present")).rows[0].present;
    const areas = (hasAreas && can(Permission.WarehousesRead, Permission.WarehousesWrite, Permission.UsersWrite, Permission.UsersRead))
      ? (await this.db.pool.query(`SELECT id,warehouse_id AS "warehouseId",code,name,active,created_at AS "createdAt"
          FROM sasco.warehouse_areas ORDER BY code`)).rows : [];
    return { users, groups, shifts, warehouses, areas, permissionCatalog };
  }

  private async write<T>(actor: SessionUser, permission: string, run: (client: PoolClient) => Promise<T>) {
    return this.db.transaction(async client => {
      const authorized = await client.query(`SELECT 1 FROM sasco.users u JOIN sasco.user_groups ug ON ug.user_id=u.id
        JOIN sasco.groups g ON g.id=ug.group_id WHERE u.id=$1 AND u.active AND $2=ANY(g.permissions) LIMIT 1`, [actor.id, permission]);
      if (!authorized.rowCount) throw new ForbiddenException("Quyền thực hiện thao tác không còn hiệu lực.");
      const result = await run(client);
      const admin = await client.query(`SELECT 1 FROM sasco.users u JOIN sasco.user_groups ug ON ug.user_id=u.id
        JOIN sasco.groups g ON g.id=ug.group_id WHERE u.active AND g.system LIMIT 1`);
      if (!admin.rowCount) throw new ConflictException("Phải giữ ít nhất một quản trị viên hệ thống đang hoạt động.");
      return result;
    });
  }

  private async found(client: PoolClient, sql: string, values: unknown[]) {
    const result = await client.query(sql, values);
    if (!result.rowCount) throw new NotFoundException("Không tìm thấy dữ liệu. Vui lòng tải lại danh sách.");
    return result;
  }

  async saveUser(actor: SessionUser, input: UserInput, id?: string) {
    if (!id && !input.password) throw new BadRequestException("Cần nhập mật khẩu cho tài khoản mới.");
    if (id === actor.id && !input.active) throw new ConflictException("Không thể tự khóa tài khoản đang đăng nhập.");
    const passwordHash = input.password ? await hashPassword(input.password) : null;
    return this.write(actor, Permission.UsersWrite, async client => {
      const userId = id ?? randomUUID();
      if (id) {
        await this.found(client, `UPDATE sasco.users SET name=$2,email=$3,active=$4,shift_id=$5,
          password_hash=COALESCE($6,password_hash) WHERE id=$1 RETURNING id`, [id, input.name, input.email, input.active, input.shiftId, passwordHash]);
        if (!input.active || passwordHash) await client.query("DELETE FROM sasco.sessions WHERE user_id=$1", [id]);
      } else {
        await client.query("INSERT INTO sasco.users(id,name,email,password_hash,active,shift_id) VALUES ($1,$2,$3,$4,$5,$6)",
          [userId, input.name, input.email, passwordHash, input.active, input.shiftId]);
      }
      await client.query("DELETE FROM sasco.user_groups WHERE user_id=$1", [userId]);
      for (const groupId of input.groupIds) await client.query("INSERT INTO sasco.user_groups(user_id,group_id) VALUES ($1,$2)", [userId, groupId]);
      await client.query("DELETE FROM sasco.user_warehouses WHERE user_id=$1", [userId]);
      for (const warehouseId of input.warehouseIds) await client.query("INSERT INTO sasco.user_warehouses(user_id,warehouse_id) VALUES ($1,$2)", [userId, warehouseId]);
      return { id: userId };
    });
  }

  async setActive(actor: SessionUser, id: string, active: boolean) {
    if (id === actor.id && !active) throw new ConflictException("Không thể tự khóa tài khoản đang đăng nhập.");
    return this.write(actor, Permission.UsersWrite, async client => {
      await this.found(client, "UPDATE sasco.users SET active=$2 WHERE id=$1 RETURNING id", [id, active]);
      if (!active) await client.query("DELETE FROM sasco.sessions WHERE user_id=$1", [id]);
      return { id };
    });
  }

  async saveGroup(actor: SessionUser, input: GroupInput, id?: string) {
    return this.write(actor, Permission.GroupsWrite, async client => {
      const groupId = id ?? randomUUID();
      if (id) {
        const existing = await this.found(client, "SELECT system,permissions FROM sasco.groups WHERE id=$1", [id]);
        const previous = existing.rows[0];
        if (previous.system && (input.permissions.length !== previous.permissions.length || previous.permissions.some((p: string) => !input.permissions.includes(p))))
          throw new ConflictException("Không thể thay đổi quyền của nhóm quản trị hệ thống.");
        await client.query("UPDATE sasco.groups SET name=$2,description=$3,permissions=$4 WHERE id=$1", [id, input.name, input.description, [...new Set(input.permissions)]]);
      } else {
        await client.query("INSERT INTO sasco.groups(id,name,description,permissions) VALUES ($1,$2,$3,$4)", [groupId, input.name, input.description, [...new Set(input.permissions)]]);
      }
      await client.query("DELETE FROM sasco.user_groups WHERE group_id=$1", [groupId]);
      for (const userId of input.userIds) await client.query("INSERT INTO sasco.user_groups(user_id,group_id) VALUES ($1,$2)", [userId, groupId]);
      return { id: groupId };
    });
  }

  async saveShift(actor: SessionUser, input: ShiftInput, id?: string) {
    return this.write(actor, Permission.ShiftsWrite, async client => {
      const shiftId = id ?? randomUUID();
      const values = [shiftId, input.code, input.name, input.startTime, input.endTime, input.description];
      if (id) await this.found(client, "UPDATE sasco.shifts SET code=$2,name=$3,start_time=$4,end_time=$5,description=$6 WHERE id=$1 RETURNING id", values);
      else await client.query("INSERT INTO sasco.shifts(id,code,name,start_time,end_time,description) VALUES ($1,$2,$3,$4,$5,$6)", values);
      return { id: shiftId };
    });
  }

  async deleteShift(actor: SessionUser, id: string) {
    return this.write(actor, Permission.ShiftsWrite, async client => {
      await this.found(client, "DELETE FROM sasco.shifts WHERE id=$1 RETURNING id", [id]);
      return { id };
    });
  }

  async saveWarehouse(actor: SessionUser, input: WarehouseInput, id?: string) {
    return this.write(actor, Permission.WarehousesWrite, async client => {
      const warehouseId = id ?? randomUUID();
      const values = [
        warehouseId,
        input.code,
        input.name,
        input.type,
        input.address,
        input.airport,
        input.terminal,
        input.customsCode,
        input.capacity,
        input.operatingHours,
        input.managerId ?? null,
        input.phone,
        input.email,
        input.description,
        input.active,
      ];
      if (id) {
        await this.found(
          client,
          `UPDATE sasco.warehouses
           SET code=$2,name=$3,type=$4,address=$5,airport=$6,terminal=$7,customs_code=$8,
               capacity=$9,operating_hours=$10,manager_id=$11,phone=$12,email=$13,description=$14,active=$15
           WHERE id=$1 RETURNING id`,
          values,
        );
      } else {
        await client.query(
          `INSERT INTO sasco.warehouses
           (id,code,name,type,address,airport,terminal,customs_code,capacity,operating_hours,manager_id,phone,email,description,active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          values,
        );
      }
      await client.query("DELETE FROM sasco.user_warehouses WHERE warehouse_id=$1", [warehouseId]);
      for (const userId of input.userIds) await client.query("INSERT INTO sasco.user_warehouses(user_id,warehouse_id) VALUES ($1,$2)", [userId, warehouseId]);
      return { id: warehouseId };
    });
  }

  async saveArea(actor: SessionUser, input: { warehouseId?: string; code: string; name: string }, id?: string) {
    return this.write(actor, Permission.WarehousesWrite, async client => {
      const areaId = id ?? randomUUID();
      if (id) {
        const existing = await this.found(client, "SELECT warehouse_id FROM sasco.warehouse_areas WHERE id=$1", [id]);
        const warehouseId = existing.rows[0].warehouse_id;
        const duplicate = await client.query(
          "SELECT 1 FROM sasco.warehouse_areas WHERE warehouse_id=$1 AND lower(code)=lower($2) AND id<>$3",
          [warehouseId, input.code, id],
        );
        if (duplicate.rowCount) throw new ConflictException("Mã khu vực đã tồn tại trong kho này.");
        await client.query(
          "UPDATE sasco.warehouse_areas SET code=$2,name=$3,updated_at=now(),updated_by=$4 WHERE id=$1",
          [id, input.code, input.name, actor.id],
        );
      } else {
        if (!input.warehouseId) throw new BadRequestException("Cần chọn kho/cửa hàng cho khu vực mới.");
        const warehouse = await client.query("SELECT 1 FROM sasco.warehouses WHERE id=$1", [input.warehouseId]);
        if (!warehouse.rowCount) throw new NotFoundException("Không tìm thấy kho/cửa hàng.");
        const duplicate = await client.query(
          "SELECT 1 FROM sasco.warehouse_areas WHERE warehouse_id=$1 AND lower(code)=lower($2)",
          [input.warehouseId, input.code],
        );
        if (duplicate.rowCount) throw new ConflictException("Mã khu vực đã tồn tại trong kho này.");
        await client.query(
          "INSERT INTO sasco.warehouse_areas(id,warehouse_id,code,name,active,created_by,updated_by) VALUES ($1,$2,$3,$4,true,$5,$5)",
          [areaId, input.warehouseId, input.code, input.name, actor.id],
        );
      }
      return { id: areaId };
    });
  }

  async setAreaActive(actor: SessionUser, id: string, active: boolean) {
    return this.write(actor, Permission.WarehousesWrite, async client => {
      await this.found(client, "UPDATE sasco.warehouse_areas SET active=$2,updated_at=now(),updated_by=$3 WHERE id=$1 RETURNING id", [id, active, actor.id]);
      return { id };
    });
  }

  async deleteArea(actor: SessionUser, id: string) {
    return this.write(actor, Permission.WarehousesWrite, async client => {
      try {
        await this.found(client, "DELETE FROM sasco.warehouse_areas WHERE id=$1 RETURNING id", [id]);
        return { id };
      } catch (error: any) {
        if (error?.code === PostgresError.ForeignKey) {
          throw new ConflictException("Khu vực này đã có dữ liệu kiểm kê hoặc vị trí RFID liên kết. Vui lòng tắt kích hoạt (chuyển sang Ngừng hoạt động) thay vì xóa.");
        }
        throw error;
      }
    });
  }

  /**
   * Reset toàn bộ dữ liệu nghiệp vụ của phần mềm; chỉ giữ lại:
   * Người dùng, Nhóm người dùng, Ca làm việc, Kho/Cửa hàng, Loại hàng hóa, Nhóm hàng hóa, Đơn vị tính,
   * Camera giám sát & liên kết cổng (cùng lịch sử migration và phiên đăng nhập hiện tại).
   */
  async resetSoftware(actor: SessionUser) {
    return this.db.transaction(async client => {
      const authorized = await client.query(
        `SELECT 1 FROM sasco.users u
         JOIN sasco.user_groups ug ON ug.user_id = u.id
         JOIN sasco.groups g ON g.id = ug.group_id
         WHERE u.id = $1 AND u.active AND g.system
         LIMIT 1`,
        [actor.id],
      );
      if (!authorized.rowCount) {
        throw new ForbiddenException("Chỉ quản trị viên hệ thống mới được phép Reset phần mềm.");
      }

      const { rows } = await client.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'sasco' AND table_type = 'BASE TABLE'
         ORDER BY table_name`,
      );
      const targets = rows.map(r => r.table_name).filter(name => !RESET_PRESERVED_TABLES.has(name));
      if (targets.length > 0) {
        const quoted = targets.map(name => `sasco."${name.replace(/"/g, '""')}"`).join(", ");
        await client.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
      }

      return { reset: true, clearedTables: targets.length };
    });
  }
}
