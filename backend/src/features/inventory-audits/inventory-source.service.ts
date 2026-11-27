import { BadRequestException, ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { SessionUser } from "../../admin/contracts";
import { Permission } from "../../admin/keys";
import { DatabaseService } from "../../database.service";
import { RfidStatus } from "../rfid/entities/rfid-tag.entity";
import { InventoryAuditStatus as Status, InventoryAuditMovementBucket as Bucket, InventoryLedgerType as Ledger } from "./inventory-audit.keys";
import { AuditTable as Table, insertRecord } from "./inventory-audit.store";
import type { SourceEvent } from "./dto/inventory-audit.dto";

/** Integration boundary: caller only submits finalized transactions, never pending/failed payment attempts. */
@Injectable()
export class InventorySourceService {
  constructor(private readonly db: DatabaseService) {}
  async record(actor: SessionUser, input: SourceEvent) {
    if (!actor.permissions.includes(Permission.AuditsIntegrate) || !actor.warehouseIds.includes(input.warehouseId))
      throw new ForbiddenException("Bạn không có quyền đồng bộ tồn cho kho này.");
    const epcs = [...new Set(input.epcs)].sort();
    const effective = new Date(input.effectiveAt);
    if (effective.getTime() > Date.now()) throw new BadRequestException("Thời điểm giao dịch không được ở tương lai.");
    const normalized = { ...input, epcs, effectiveAt: effective.toISOString() };
    const hash = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
    return this.db.transaction(async c => {
      const existing = (await c.query("SELECT id,payload_hash FROM sasco.inventory_source_events WHERE source_system=$1 AND source_id=$2", [input.sourceSystem, input.sourceId])).rows[0];
      if (existing) {
        if (existing.payload_hash !== hash) throw new ConflictException("Mã giao dịch nguồn đã tồn tại với nội dung khác.");
        return { id: existing.id, duplicate: true };
      }
      if (!(await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 AND active FOR UPDATE", [input.warehouseId])).rowCount)
        throw new BadRequestException("Kho không hoạt động.");
      if ((await c.query("SELECT 1 FROM sasco.inventory_audits WHERE warehouse_id=$1 AND status<>ALL($2::text[])", [input.warehouseId, [Status.Scheduled, Status.Working, Status.Closed, Status.Cancelled]])).rowCount)
        throw new ConflictException("Kho đang kiểm kê. Hoàn tất/hủy kiểm kê trước khi đồng bộ giao dịch mới.");
      const lastCutoff = (await c.query("SELECT max(cutoff_at) AS cutoff FROM sasco.inventory_audits WHERE warehouse_id=$1 AND status=$2", [input.warehouseId, Status.Closed])).rows[0].cutoff;
      if (lastCutoff && effective < lastCutoff) throw new ConflictException("Giao dịch đến muộn thuộc ca đã chốt; cần xử lý điều chỉnh riêng.");
      const tags = (await c.query(`SELECT t.*,l.area_id,l.warehouse_id AS last_warehouse_id FROM sasco.rfid_tags t
        LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id WHERE epc=ANY($1::text[]) ORDER BY t.id FOR UPDATE OF t`, [epcs])).rows;
      if (tags.length !== epcs.length) throw new BadRequestException("Có EPC chưa được đăng ký.");
      const incoming = [Bucket.Receipt, Bucket.Return].includes(input.bucket as typeof Bucket.Receipt | typeof Bucket.Return);
      for (const tag of tags) {
        if (incoming ? tag.status !== (input.bucket === Bucket.Receipt ? RfidStatus.Created : RfidStatus.Sold)
          : tag.status !== RfidStatus.InStock || tag.warehouse_id !== input.warehouseId)
          throw new ConflictException(`EPC ${tag.epc} không ở trạng thái phù hợp để ghi nhận giao dịch.`);
        if (!incoming && input.areaId && tag.area_id !== input.areaId) throw new ConflictException("EPC không thuộc khu vực giao dịch.");
        if (input.bucket === Bucket.Return && tag.last_warehouse_id !== input.warehouseId) throw new ConflictException("Không xác định được lần bán của EPC tại kho này.");
      }
      const event = await insertRecord(c, Table.Sources, { warehouse_id: input.warehouseId, area_id: input.areaId,
        source_system: input.sourceSystem, source_id: input.sourceId, payload_hash: hash, bucket: input.bucket,
        document_code: input.documentCode, effective_at: effective, counter_code: input.counterCode }, actor.id);
      const skus = [...new Set(tags.map(t => t.sku_id as string))];
      for (const sku of skus) {
        const group = tags.filter(t => t.sku_id === sku);
        const before = Number((await c.query("SELECT count(*) FROM sasco.rfid_tags WHERE warehouse_id=$1 AND sku_id=$2 AND status=$3", [input.warehouseId, sku, RfidStatus.InStock])).rows[0].count);
        const balance = (await c.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2 FOR UPDATE", [input.warehouseId, sku])).rows[0];
        if ((balance?.quantity ?? 0) !== before) throw new ConflictException("Tồn SKU và EPC chưa khớp; không tự sửa số dư khi đồng bộ.");
        const delta = (incoming ? 1 : -1) * group.length;
        const movement = await insertRecord(c, Table.Ledger, { warehouse_id: input.warehouseId, sku_id: sku,
          type: incoming ? Ledger.Receipt : Ledger.Issue, quantity_change: delta, quantity_after: before + delta,
          ref_type: input.bucket, ref_id: event.id, effective_at: effective, note: input.documentCode }, actor.id);
        await c.query(`INSERT INTO sasco.inventory_balances(warehouse_id,sku_id,quantity,last_movement_at,created_by,updated_by)
          VALUES ($1,$2,$3,$4,$5,$5) ON CONFLICT(warehouse_id,sku_id) DO UPDATE SET quantity=excluded.quantity,last_movement_at=excluded.last_movement_at,updated_by=$5`,
          [input.warehouseId, sku, before + delta, effective, actor.id]);
        for (const tag of group) {
          const area = incoming ? input.areaId : tag.area_id;
          await c.query("INSERT INTO sasco.inventory_movement_tag_links(movement_id,tag_id,area_id) VALUES ($1,$2,$3)", [movement.id, tag.id, area]);
          await c.query(`INSERT INTO sasco.inventory_tag_locations(tag_id,warehouse_id,area_id,last_seen_at,device_code,created_by,updated_by)
            VALUES ($1,$2,$3,$4,$5,$6,$6) ON CONFLICT(tag_id) DO UPDATE SET warehouse_id=excluded.warehouse_id,area_id=excluded.area_id,
            last_seen_at=excluded.last_seen_at,device_code=excluded.device_code,updated_by=$6`, [tag.id, input.warehouseId, area, effective, input.sourceSystem, actor.id]);
          await c.query("UPDATE sasco.rfid_tags SET status=$2,warehouse_id=$3,stocked_at=CASE WHEN $4 THEN $5 ELSE stocked_at END,updated_by=$6 WHERE id=$1",
            [tag.id, incoming ? RfidStatus.InStock : input.bucket === Bucket.Sale ? RfidStatus.Sold : RfidStatus.Lost,
              incoming ? input.warehouseId : null, incoming, effective, actor.id]);
        }
      }
      return { id: event.id, duplicate: false };
    });
  }
}
