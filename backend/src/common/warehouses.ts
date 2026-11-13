import type { Pool } from "pg";
import type { SessionUser } from "../admin/contracts";

export interface AssignedWarehouse { id: string; code: string; name: string }

/** Kho đang hoạt động mà người dùng được gán, cho các ô chọn kho ở màn hình nghiệp vụ. */
export async function listAssignedWarehouses(pool: Pick<Pool, "query">, actor: SessionUser): Promise<AssignedWarehouse[]> {
  return (await pool.query(
    "SELECT id, code, name FROM sasco.warehouses WHERE id = ANY($1::uuid[]) AND active ORDER BY code", [actor.warehouseIds])).rows;
}
