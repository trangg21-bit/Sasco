
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { WarehouseType } from "../../admin/keys";
import { auditColumns, insertAudit, newEntityId, notDeleted, softDelete, softDeleteColumns, updateAudit } from "../../common/entities";
import { listAssignedWarehouses } from "../../common/warehouses";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { InventoryService } from "../inventory/inventory.service";
import { MovementType } from "../inventory/entities/inventory.entity";
import { RfidStatus } from "../rfid/entities/rfid-tag.entity";
import { RfidService } from "../rfid/rfid.service";
import { InventoryAuditStatus as AuditStatus } from "../inventory-audits/inventory-audit.keys";
import { ImportQuery, ReceiptExportQuery, ReceiptInput, ReceiptLineInput, ReceiptListQuery } from "./dto/receipt.dto";
import { ReceiptLine, ReceiptReference, ReceiptStatus, ReceiptStatusValue, ReceiptView } from "./entities/receipt.entity";
import { SkusService } from "../skus/skus.service";
import { buildImportTemplate, buildReceiptExport, ImportResult, parseImportRows, resolveImportRows } from "./receipts.excel";
import { readSheetRows } from "../../common/excel";

const SELECT = `SELECT r.id, r.code, r.warehouse_id AS "warehouseId", w.name AS "warehouseName", r.supplier_name AS "supplierName",
  to_char(r.receipt_date, 'YYYY-MM-DD') AS "receiptDate", r.invoice_no AS "invoiceNo", r.note, r.status,
  r.discrepancy_reason AS "discrepancyReason", r.total_quantity AS "totalQuantity", r.total_amount::float8 AS "totalAmount",
  r.completed_at AS "completedAt", r.completed_by AS "completedBy", cu.name AS "completedByName",
  r.cancelled_at AS "cancelledAt", r.cancelled_by AS "cancelledBy", xu.name AS "cancelledByName", r.cancel_reason AS "cancelReason",
  uc.name AS "createdByName", ${auditColumns("r")}, ${softDeleteColumns("r")}
  FROM sasco.receipts r
  JOIN sasco.warehouses w ON w.id = r.warehouse_id
  JOIN sasco.users uc ON uc.id = r.created_by
  LEFT JOIN sasco.users cu ON cu.id = r.completed_by
  LEFT JOIN sasco.users xu ON xu.id = r.cancelled_by`;

/** Cột client được phép sắp xếp → biểu thức SQL. */
const SORTABLE = {
  code: "r.code", warehouseName: "w.name", supplierName: "r.supplier_name", receiptDate: "r.receipt_date", status: "r.status",
  totalQuantity: "r.total_quantity", totalAmount: "r.total_amount", createdByName: "uc.name", createdAt: "r.created_at", completedAt: "r.completed_at", updatedAt: "r.updated_at",
};

/** Chặn giao dịch nhận hàng quá lớn. */
const MAX_UNITS_PER_RECEIPT = 50_000;
const MAX_EXPORT_ROWS = 5000;

@Injectable()
export class ReceiptsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly inventory: InventoryService,
    private readonly rfid: RfidService,
    private readonly skus: SkusService,
  ) { }

  /* ───────────── Đọc ───────────── */

  myWarehouses(actor: SessionUser) { return listAssignedWarehouses(this.db.pool, actor); }

  /** Điều kiện lọc dùng chung cho danh sách và xuất Excel. Chỉ thấy phiếu của kho được gán. */
  private filters(actor: SessionUser, query: ReceiptExportQuery) {
    const values: unknown[] = [actor.warehouseIds];
    const where = [notDeleted("r"), "r.warehouse_id = ANY($1::uuid[])"];
    const add = (sql: string, value: unknown) => { values.push(value); where.push(sql.replaceAll("?", `$${values.length}`)); };
    if (query.q) add("(r.code ILIKE ? OR r.supplier_name ILIKE ? OR r.invoice_no ILIKE ?)", likeContains(query.q));
    if (query.status) add("r.status = ?", query.status);
    if (query.warehouseId) add("r.warehouse_id = ?", query.warehouseId);
    if (query.dateFrom) add("r.receipt_date >= ?::date", query.dateFrom);
    if (query.dateTo) add("r.receipt_date <= ?::date", query.dateTo);
    return { values, clause: where.join(" AND ") };
  }

  async list(actor: SessionUser, query: ReceiptListQuery): Promise<Page<ReceiptView>> {
    const { values, clause } = this.filters(actor, query);
    const total = Number((await this.db.pool.query(`SELECT count(*) FROM sasco.receipts r WHERE ${clause}`, values)).rows[0].count);
    const rows = (await this.db.pool.query(
      `${SELECT} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "r.receipt_date DESC, r.created_at DESC")}, r.id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, offsetOf(query.page, query.pageSize)],
    )).rows as ReceiptView[];
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  async get(actor: SessionUser, id: string, client?: Pick<PoolClient, "query">): Promise<ReceiptView> {
    const db = client ?? this.db.pool;
    const found = await db.query(`${SELECT} WHERE r.id = $2 AND ${notDeleted("r")} AND r.warehouse_id = ANY($1::uuid[])`, [actor.warehouseIds, id]);
    if (!found.rowCount) throw new NotFoundException("Không tìm thấy phiếu nhập.");
    const lines = await db.query(
      `SELECT l.id, l.receipt_id AS "receiptId", l.line_no AS "lineNo", l.sku_id AS "skuId", k.code AS "skuCode", k.name AS "skuName",
         l.quantity, l.received_quantity AS "receivedQuantity", l.unit_cost::float8 AS "unitCost", l.line_amount::float8 AS "lineAmount", l.lot_no AS "lotNo",
         to_char(l.expiry_date, 'YYYY-MM-DD') AS "expiryDate", ${auditColumns("l")}
       FROM sasco.receipt_lines l JOIN sasco.skus k ON k.id = l.sku_id WHERE l.receipt_id = $1 ORDER BY l.line_no`, [id]);
    return { ...found.rows[0], lines: lines.rows as ReceiptLine[] };
  }

  /* ───────────── Ghi ───────────── */

  async create(actor: SessionUser, input: ReceiptInput): Promise<ReceiptView> {
    return this.db.transaction(async client => {
      await this.assertWarehouse(client, actor, input.warehouseId);
      await this.skus.assertUsable(client, input.lines.map(l => l.skuId));
      const id = newEntityId();
      const audit = insertAudit(9);
      const totals = totalsOf(input.lines);
      await client.query(
        `INSERT INTO sasco.receipts (id, code, warehouse_id, supplier_name, receipt_date, invoice_no, note, total_quantity, total_amount, ${audit.columns})
         VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $10, ${audit.values})`,
        [id, await this.nextCode(client, actor, input.receiptDate), input.warehouseId, input.supplierName, input.receiptDate, input.invoiceNo, input.note, totals.quantity, actor.id, totals.amount],
      );
      await this.writeLines(client, actor, id, input.lines);
      return this.get(actor, id, client);
    });
  }

  async update(actor: SessionUser, id: string, input: ReceiptInput): Promise<ReceiptView> {
    return this.db.transaction(async client => {
      await this.lockDraft(client, actor, id, "Chỉ sửa được phiếu ở trạng thái Nháp.");
      await this.assertWarehouse(client, actor, input.warehouseId);
      await this.skus.assertUsable(client, input.lines.map(l => l.skuId));
      const totals = totalsOf(input.lines);
      await client.query(
        `UPDATE sasco.receipts SET warehouse_id = $2, supplier_name = $3, receipt_date = $4::date, invoice_no = $5, note = $6,
           total_quantity = $7, total_amount = $8, discrepancy_reason = NULL, ${updateAudit(9)} WHERE id = $1`,
        [id, input.warehouseId, input.supplierName, input.receiptDate, input.invoiceNo, input.note, totals.quantity, totals.amount, actor.id],
      );
      // Editing a draft restarts receiving. Remove reservations before replacing their referenced lines.
      await client.query("DELETE FROM sasco.receipt_tag_reads WHERE receipt_id = $1", [id]);
      await client.query("DELETE FROM sasco.receipt_lines WHERE receipt_id = $1", [id]);
      await this.writeLines(client, actor, id, input.lines);
      return this.get(actor, id, client);
    });
  }

  /** Xóa mềm phiếu Nháp. */
  async remove(actor: SessionUser, id: string): Promise<void> {
    await this.db.transaction(async client => {
      await this.lockDraft(client, actor, id, "Chỉ xóa được phiếu ở trạng thái Nháp.");
      await client.query("UPDATE sasco.receipt_tag_reads SET reserved=false WHERE receipt_id=$1", [id]);
      await client.query(`UPDATE sasco.receipts SET ${softDelete(2)} WHERE id = $1`, [id, actor.id]);
    });
  }

  async cancel(actor: SessionUser, id: string, reason: string): Promise<ReceiptView> {
    return this.db.transaction(async client => {
      await this.lockDraft(client, actor, id, "Chỉ hủy được phiếu ở trạng thái Nháp.");
      await client.query("UPDATE sasco.receipt_tag_reads SET reserved=false WHERE receipt_id=$1", [id]);
      await client.query(
        `UPDATE sasco.receipts SET status = $2, cancelled_at = now(), cancelled_by = $3, cancel_reason = $4, ${updateAudit(3)} WHERE id = $1`,
        [id, ReceiptStatus.Cancelled, actor.id, reason],
      );
      return this.get(actor, id, client);
    });
  }

  async reads(actor: SessionUser, id: string, client: Pick<PoolClient, "query"> = this.db.pool) {
    await this.get(actor, id, client);
    return (await client.query(`SELECT r.tag_id AS "tagId", r.line_id AS "lineId", t.epc, k.code AS "skuCode", k.name AS "skuName", r.scanned_at AS "scannedAt"
      FROM sasco.receipt_tag_reads r JOIN sasco.rfid_tags t ON t.id=r.tag_id JOIN sasco.skus k ON k.id=t.sku_id
      WHERE r.receipt_id=$1 ORDER BY r.scanned_at DESC`, [id])).rows;
  }

  async receive(actor: SessionUser, id: string, epc: string) {
    return this.db.transaction(async client => {
      await this.lockDraft(client, actor, id, "Chỉ quét nhận hàng cho phiếu nháp.");
      const tag = (await client.query("SELECT id,sku_id,status FROM sasco.rfid_tags WHERE epc=$1 FOR UPDATE", [epc])).rows[0];
      if (!tag) throw new BadRequestException("EPC chưa được gán cho SKU. Tạo đợt tem và gán EPC trước khi nhận hàng.");
      const existing = await client.query("SELECT 1 FROM sasco.receipt_tag_reads WHERE receipt_id=$1 AND tag_id=$2", [id, tag.id]);
      if (existing.rowCount) {
        // A repeated physical read confirms the same item; record its latest scan without counting it twice.
        await client.query("UPDATE sasco.receipt_tag_reads SET scanned_at=now(),scanned_by=$3 WHERE receipt_id=$1 AND tag_id=$2", [id, tag.id, actor.id]);
        return this.reads(actor, id, client);
      }
      if (tag.status !== RfidStatus.Created) throw new ConflictException("Tem đã nhập kho, đã bán, thất lạc hoặc bị hủy; không thể nhận lại.");
      const line = (await client.query("SELECT id FROM sasco.receipt_lines WHERE receipt_id=$1 AND sku_id=$2", [id, tag.sku_id])).rows[0];
      if (!line) throw new BadRequestException("SKU của EPC không nằm trong phiếu nhập. Thẻ không được tính vào số lượng nhận.");
      if ((await client.query("SELECT 1 FROM sasco.receipt_tag_reads WHERE tag_id=$1 AND reserved", [tag.id])).rowCount) throw new ConflictException("EPC đang được nhận ở phiếu khác.");
      await client.query(`INSERT INTO sasco.receipt_tag_reads(receipt_id,tag_id,line_id,scanned_by) VALUES($1,$2,$3,$4)`, [id, tag.id, line.id, actor.id]);
      // Đọc được EPC là bằng chứng xác minh thẻ, không phải bằng chứng đã in hoặc ghi chip.
      await client.query("UPDATE sasco.label_print_items SET verified_at=COALESCE(verified_at,now()),verified_by=$2 WHERE tag_id=$1", [tag.id, actor.id]);
      return this.reads(actor, id, client);
    });
  }

  async removeRead(actor: SessionUser, id: string, tagId: string) {
    return this.db.transaction(async client => {
      await this.lockDraft(client, actor, id, "Chỉ gỡ thẻ khỏi phiếu nháp.");
      await client.query("DELETE FROM sasco.receipt_tag_reads WHERE receipt_id=$1 AND tag_id=$2", [id, tagId]);
      return this.reads(actor, id, client);
    });
  }

  /** Chốt đúng EPC đã nhận; khóa phiếu và thẻ, cộng tồn và lưu liên kết trong cùng giao dịch. */
  async complete(actor: SessionUser, id: string, discrepancyReason?: string): Promise<ReceiptView> {
    return this.db.transaction(async client => {
      const locked = (await client.query(`SELECT status,warehouse_id FROM sasco.receipts WHERE id=$1 AND ${notDeleted()} FOR UPDATE`, [id])).rows[0];
      if (!locked || !actor.warehouseIds.includes(locked.warehouse_id)) throw new NotFoundException("Không tìm thấy phiếu nhập.");
      if (locked.status === ReceiptStatus.Completed) return this.get(actor, id, client);
      const receipt = await this.lockDraft(client, actor, id, "Phiếu đã hủy, không thể hoàn tất.");
      await this.assertWarehouse(client, actor, receipt.warehouseId);
      const lines = (await client.query(`SELECT id,sku_id AS "skuId",quantity,unit_cost::float8 AS "unitCost" FROM sasco.receipt_lines WHERE receipt_id=$1 ORDER BY line_no`, [id])).rows;
      const tags = (await client.query(`SELECT t.id,t.status,t.sku_id,r.line_id FROM sasco.receipt_tag_reads r JOIN sasco.rfid_tags t ON t.id=r.tag_id
        WHERE r.receipt_id=$1 AND r.reserved ORDER BY t.id FOR UPDATE OF t`, [id])).rows;
      if (!tags.length || tags.length > MAX_UNITS_PER_RECEIPT) throw new BadRequestException("Cần quét ít nhất một EPC hợp lệ, tối đa 50.000 thẻ mỗi phiếu.");
      if (tags.some(t => t.status !== RfidStatus.Created || !lines.some(l => l.id === t.line_id && l.skuId === t.sku_id))) throw new ConflictException("Trạng thái thẻ đã thay đổi. Gỡ thẻ không hợp lệ rồi quét lại.");
      const mismatch = lines.some(l => tags.filter(t => t.line_id === l.id).length !== l.quantity);
      if (mismatch && !discrepancyReason?.trim()) throw new BadRequestException("Số lượng thực nhận lệch phiếu. Cần nhập lý do chênh lệch.");
      let amount = 0;
      for (const line of lines) {
        const actual = tags.filter(t => t.line_id === line.id);
        await client.query("UPDATE sasco.receipt_lines SET received_quantity=$2::int,line_amount=unit_cost*$2::int WHERE id=$1", [line.id, actual.length]);
        amount += actual.length * (line.unitCost ?? 0);
        if (!actual.length) continue;
        const movementId = newEntityId();
        await this.inventory.apply(client, {
          warehouseId: receipt.warehouseId, skuId: line.skuId, quantityChange: actual.length, type: MovementType.Receipt,
          refType: ReceiptReference.Type, refId: id, note: `Nhập kho theo phiếu ${receipt.code}`, actorId: actor.id, movementId
        });
        await client.query(`UPDATE sasco.rfid_tags SET status=$2,warehouse_id=$3,receipt_line_id=$4,stocked_at=now(),${updateAudit(5)} WHERE id=ANY($1::uuid[])`,
          [actual.map(t => t.id), RfidStatus.InStock, receipt.warehouseId, line.id, actor.id]);
        await client.query(`INSERT INTO sasco.inventory_movement_tag_links(movement_id,tag_id,area_id) SELECT $1,unnest($2::uuid[]),NULL`, [movementId, actual.map(t => t.id)]);
      }
      await client.query("UPDATE sasco.receipt_tag_reads SET reserved=false WHERE receipt_id=$1", [id]);
      await client.query(`UPDATE sasco.receipts SET status=$2,completed_at=now(),completed_by=$3,total_quantity=$4,total_amount=$5,discrepancy_reason=$6,${updateAudit(3)} WHERE id=$1`,
        [id, ReceiptStatus.Completed, actor.id, tags.length, amount, mismatch ? discrepancyReason!.trim() : null]);
      return this.get(actor, id, client);
    });
  }

  /**
   * Hủy phiếu ĐÃ hoàn tất = đảo nhập kho, không sửa hay xóa lịch sử. Trong MỘT giao dịch: với từng dòng trừ lại tồn và ghi biến động
   * `adjust` âm (gắn EPC để kiểm kê truy vết được), vô hiệu RFID đã sinh khi hoàn tất, rồi đổi phiếu sang `cancelled` kèm người / lý do.
   * Từ chối (409) khi kho đang kiểm kê, hàng đã rời kho (RFID đã bán / chuyển / thất lạc) hoặc tồn hiện tại không đủ để trừ.
   */
  async reverse(actor: SessionUser, id: string, reason: string): Promise<ReceiptView> {
    return this.db.transaction(async client => {
      const receipt = await this.lockReceipt(client, actor, id, ReceiptStatus.Completed, "Chỉ hủy theo cách này được phiếu đã hoàn tất.");
      const counting = await client.query(
        "SELECT 1 FROM sasco.inventory_audits WHERE warehouse_id = $1 AND status <> ALL($2::text[]) LIMIT 1",
        [receipt.warehouseId, [AuditStatus.Scheduled, AuditStatus.Working, AuditStatus.Closed, AuditStatus.Cancelled]]);
      if (counting.rowCount) throw new ConflictException("Kho đang có phiên kiểm kê chưa chốt. Hoàn tất hoặc hủy phiên kiểm kê trước khi hủy phiếu nhập.");

      const lines = (await client.query(
        `SELECT id, sku_id AS "skuId", COALESCE(received_quantity,quantity) AS quantity FROM sasco.receipt_lines WHERE receipt_id = $1 ORDER BY line_no`, [id])).rows as { id: string; skuId: string; quantity: number }[];
      const tags = await this.rfid.voidForReceipt(client, actor, id, receipt.warehouseId, `Hủy phiếu nhập ${receipt.code}`);

      for (const line of lines) {
        const lineTags = tags.filter(t => t.receiptLineId === line.id);
        // Phiếu cũ hoàn tất khi chưa sinh RFID (0 thẻ) vẫn đảo được: chỉ trừ tồn. Có thẻ nhưng lệch số lượng là dữ liệu bất thường, cần đối soát.
        if (lineTags.length !== 0 && lineTags.length !== line.quantity) {
          throw new ConflictException(`Dòng phiếu có ${lineTags.length.toLocaleString("vi-VN")} RFID nhưng nhập ${line.quantity.toLocaleString("vi-VN")}, không thể tự đảo. Cần đối soát RFID trước.`);
        }
        if (line.quantity === 0) continue;
        const movementId = newEntityId();
        try {
          await this.inventory.apply(client, {
            warehouseId: receipt.warehouseId, skuId: line.skuId, quantityChange: -line.quantity, type: MovementType.Adjust,
            refType: ReceiptReference.Type, refId: id, note: `Hủy phiếu nhập ${receipt.code}`, actorId: actor.id, movementId,
          });
        } catch (error) {
          if (error instanceof ConflictException) throw new ConflictException("Tồn kho không đủ để trừ lại: hàng của phiếu đã được xuất hoặc bán.");
          throw error;
        }
        if (lineTags.length > 0) {
          await client.query(
            `INSERT INTO sasco.inventory_movement_tag_links (movement_id, tag_id, area_id)
             SELECT $1, u.id, u.area_id FROM unnest($2::uuid[], $3::uuid[]) AS u(id, area_id)`,
            [movementId, lineTags.map(t => t.id), lineTags.map(t => t.areaId)]);
        }
      }
      await client.query(
        `UPDATE sasco.receipts SET status = $2, cancelled_at = now(), cancelled_by = $3, cancel_reason = $4, ${updateAudit(3)} WHERE id = $1`,
        [id, ReceiptStatus.Cancelled, actor.id, reason],
      );
      return this.get(actor, id, client);
    });
  }

  /* ───────────── Import / Export Excel ───────────── */

  /** Kiểm tra file Excel và trả về các dòng hợp lệ + lỗi theo dòng. Chưa ghi gì vào database. */
  async importLines(buffer: Buffer, query: ImportQuery): Promise<ImportResult> {
    const parsed = parseImportRows(await readSheetRows(buffer));
    const lookup = await this.skus.resolveRefs(parsed.parsed.map(p => p.sku));
    return resolveImportRows(parsed, lookup, { duplicates: query.duplicates, receiptDate: query.receiptDate });
  }

  /** SKU đang hoạt động theo từ khóa (mã / tên), cho ô chọn SKU trong form phiếu. */
  skuOptions(q: string | undefined) { return this.skus.options(q); }

  /** Tra cứu SKU theo barcode cho máy quét mã vạch phiếu nhập (bảo toàn số 0 đầu). */
  skuByBarcode(barcode: string) { return this.skus.findByBarcode(barcode); }

  importTemplate() { return buildImportTemplate(); }

  async export(actor: SessionUser, query: ReceiptExportQuery): Promise<Buffer> {
    const { values, clause } = this.filters(actor, query);
    const rows = (await this.db.pool.query(
      `${SELECT} WHERE ${clause} ORDER BY ${orderBy(query.sorting, SORTABLE, "r.receipt_date DESC, r.created_at DESC")}, r.id LIMIT ${MAX_EXPORT_ROWS}`, values)).rows as ReceiptView[];
    return buildReceiptExport(rows.map(r => ({
      code: r.code, warehouseName: r.warehouseName, supplierName: r.supplierName, receiptDate: r.receiptDate, invoiceNo: r.invoiceNo,
      status: r.status, totalQuantity: r.totalQuantity, totalAmount: r.totalAmount, createdByName: r.createdByName, createdAt: r.createdAt, note: r.note,
    })));
  }

  /* ───────────── Nội bộ ───────────── */

  /** Kho nhận phải đang hoạt động và được gán cho người dùng. */
  private async assertWarehouse(client: PoolClient, actor: SessionUser, warehouseId: string) {
    if (!actor.warehouseIds.includes(warehouseId)) throw new ForbiddenException("Bạn không được gán vào kho này.");
    const wh = await client.query("SELECT active, type FROM sasco.warehouses WHERE id = $1", [warehouseId]);
    if (!wh.rowCount) throw new NotFoundException("Không tìm thấy kho.");
    if (wh.rows[0].type !== WarehouseType.Warehouse) throw new BadRequestException("Chọn địa điểm thuộc loại Kho để nhận hàng.");
    if (!wh.rows[0].active) throw new BadRequestException("Kho đã ngừng hoạt động.");
  }

  /** Khóa phiếu để sửa; phải thuộc kho được gán và đang Nháp, nếu không báo `notDraft`. */
  private lockDraft(client: PoolClient, actor: SessionUser, id: string, notDraft: string) {
    return this.lockReceipt(client, actor, id, ReceiptStatus.Draft, notDraft);
  }

  /** Khóa phiếu; phải thuộc kho được gán và đang ở trạng thái `expected`, nếu không báo `wrongStatus` (409). */
  private async lockReceipt(client: PoolClient, actor: SessionUser, id: string, expected: ReceiptStatusValue, wrongStatus: string) {
    const found = await client.query(
      `SELECT code, status, warehouse_id AS "warehouseId" FROM sasco.receipts WHERE id = $1 AND ${notDeleted()} FOR UPDATE`, [id]);
    const row = found.rows[0] as { code: string; status: ReceiptStatusValue; warehouseId: string } | undefined;
    if (!row || !actor.warehouseIds.includes(row.warehouseId)) throw new NotFoundException("Không tìm thấy phiếu nhập.");
    if (row.status !== expected) throw new ConflictException(wrongStatus);
    return row;
  }

  /** Mã phiếu `PN-yymm-0001`, đếm theo tháng của ngày chứng từ; cấp số trong cùng giao dịch nên không trùng khi tạo đồng thời. */
  private async nextCode(client: PoolClient, actor: SessionUser, receiptDate: string): Promise<string> {
    const period = receiptDate.slice(2, 4) + receiptDate.slice(5, 7);
    const next = await client.query(
      `INSERT INTO sasco.document_sequences (prefix, period, last_number, created_by, updated_by) VALUES ('PN', $1, 1, $2, $2)
       ON CONFLICT (prefix, period) DO UPDATE SET last_number = sasco.document_sequences.last_number + 1, updated_by = $2
       RETURNING last_number`, [period, actor.id]);
    return `PN-${period}-${String(next.rows[0].last_number).padStart(4, "0")}`;
  }

  private async writeLines(client: PoolClient, actor: SessionUser, receiptId: string, lines: ReceiptLineInput[]) {
    if (lines.length === 0) return;
    const audit = insertAudit(10);
    await client.query(
      `INSERT INTO sasco.receipt_lines (id, receipt_id, line_no, sku_id, quantity, unit_cost, line_amount, lot_no, expiry_date, ${audit.columns})
       SELECT u.id, $1, u.line_no, u.sku_id, u.quantity, u.unit_cost, u.line_amount, u.lot_no, u.expiry_date, ${audit.values}
       FROM unnest($2::uuid[], $3::int[], $4::uuid[], $5::int[], $6::numeric[], $7::numeric[], $8::varchar[], $9::date[])
         AS u(id, line_no, sku_id, quantity, unit_cost, line_amount, lot_no, expiry_date)`,
      [
        receiptId, lines.map(newEntityId), lines.map((_, i) => i + 1), lines.map(l => l.skuId), lines.map(l => l.quantity),
        lines.map(l => l.unitCost), lines.map(l => (l.unitCost === null ? null : l.unitCost * l.quantity)),
        lines.map(l => l.lotNo), lines.map(l => l.expiryDate), actor.id,
      ],
    );
  }
}

/** Tổng số lượng / tổng tiền của các dòng (dòng không có giá nhập tính 0 đồng). */
function totalsOf(lines: ReceiptLineInput[]) {
  return {
    quantity: lines.reduce((s, l) => s + l.quantity, 0),
    amount: lines.reduce((s, l) => s + (l.unitCost === null ? 0 : l.unitCost * l.quantity), 0),
  };
}
