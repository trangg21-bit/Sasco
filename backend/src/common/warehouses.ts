import type { Pool } from "pg";
import type { SessionUser } from "../admin/contracts";

export interface AssignedWarehouse {
  id: string;
  code: string;
  name: string;
  type: "warehouse" | "store";
  address: string;
  airport: string;
  terminal: string;
  operatingHours: string;
  phone: string;
  email: string;
  description: string;
}

/** Kho đang hoạt động mà người dùng được gán, cho các ô chọn kho ở màn hình nghiệp vụ. */
export async function listAssignedWarehouses(pool: Pick<Pool, "query">, actor: SessionUser): Promise<AssignedWarehouse[]> {
  return (await pool.query(
    `SELECT id, code, name, type, address, airport, terminal, operating_hours AS "operatingHours", phone, email, description
     FROM sasco.warehouses
     WHERE id = ANY($1::uuid[]) AND active
     ORDER BY type DESC, code`,
    [actor.warehouseIds],
  )).rows;
}
