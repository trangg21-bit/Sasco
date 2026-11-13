import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { InventoryAuditEventType } from "./inventory-audit.keys";

export const AuditTable = {
  Audits: "inventory_audits", Lines: "inventory_audit_lines", Tags: "inventory_audit_tags",
  Movements: "inventory_audit_movements", MovementTags: "inventory_audit_movement_tags",
  Runs: "inventory_audit_scan_runs", Reads: "inventory_audit_scan_reads", Differences: "inventory_audit_discrepancies",
  Evidence: "inventory_audit_evidence", Adjustments: "inventory_audit_adjustments", Events: "inventory_audit_events",
  Areas: "warehouse_areas", Sources: "inventory_source_events", Ledger: "inventory_movements",
} as const;
export async function insertRecord(c: PoolClient, table: typeof AuditTable[keyof typeof AuditTable], data: Record<string, unknown>, actor: string) {
  const record = { id: randomUUID(), ...data, created_by: actor, updated_by: actor };
  const entries = Object.entries(record);
  const result = await c.query(`INSERT INTO sasco.${table} (${entries.map(([key]) => key).join(",")})
    VALUES (${entries.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, entries.map(([, value]) => value));
  return result.rows[0];
}
export const writeEvent = (c: PoolClient, audit: string, actor: string,
  type: typeof InventoryAuditEventType[keyof typeof InventoryAuditEventType], details: Record<string, unknown> = {}) =>
  insertRecord(c, AuditTable.Events, { audit_id: audit, event_type: type, details: JSON.stringify(details), created_at: new Date(), updated_at: new Date() }, actor);

export function camelRow(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]));
}
