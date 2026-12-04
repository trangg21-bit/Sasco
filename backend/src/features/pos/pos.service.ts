import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { SessionUser } from "../../admin/contracts";
import { insertAudit, newEntityId, updateAudit } from "../../common/entities";
import { likeContains, offsetOf, orderBy, Page } from "../../common/pagination";
import { DatabaseService } from "../../database.service";
import { PosCardMetadataKey, PosOrderStatus, PosPassengerType, PosPaymentMethod, PosPaymentStatus, PosPurchaseConditionRule, PosScanStatus, PosSourceSystem } from "../../admin/keys";
import { Permission } from "../../admin/keys";
import { InventoryAuditMovementBucket as Bucket, InventoryLedgerType as Ledger } from "../inventory-audits/inventory-audit.keys";
import { AuditTable as Table, insertRecord } from "../inventory-audits/inventory-audit.store";
import { RfidStatus, type RfidStatusValue } from "../rfid/entities/rfid-tag.entity";
import { CreateOrderInput, PosOrderListQuery, PosPaymentListQuery, ScanEpcsInput, SimulatePaymentInput, StartPaymentInput } from "./dto/pos.dto";
import { PosPurchaseCondition, SalesOrderView, ScannedEpcResult } from "./entities/pos.entity";
import { EpayEnvironment, EpayGateway, EpayLoopbackHosts, EpayPaymentStatus, EpayProvider } from "./epay.gateway";
import { readCardMetadata } from "./card-read";

const EpayRuntimeConfigKey = { UatHttpReturnHosts: "EPAY_UAT_HTTP_RETURN_HOSTS" } as const;
const EpayDisplayFieldAllowlist = [
  "orderCode",
  "transCode",
  "transStatus",
  "totalAmount",
  "bankCode",
  "bank_code",
  "bankId",
  "bankName",
  "bank_name",
  "issuerCode",
  "issuerName",
  "partnerName",
  "walletName",
  "providerName",
  "paymentChannel",
  "payType",
  "paymentMethod",
  "methodName",
  "channelName",
  "channelCode",
  "accountMasked",
  "maskedAccount",
  "cardNo",
  "accountNo",
  "transTime",
  "payTime",
  "paymentTime",
  "errorDesc",
  "message",
] as const;

interface EpayProviderDetails {
  bankCode: string | null;
  bankName: string | null;
  paymentChannel: string | null;
  accountMasked: string | null;
  paidAt: Date | null;
  meta: Record<string, unknown> | null;
}

function pickText(source: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const val = source[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

function parseEpayTime(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return null;
    const compact = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s);
    if (compact) {
      const iso = `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}+07:00`;
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (/^\d{10,13}$/.test(s)) {
      const n = Number(s);
      const d = new Date(s.length <= 10 ? n * 1000 : n);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function extractEpayProviderDetails(
  transaction: Record<string, unknown>,
  fallback?: Record<string, unknown>,
): EpayProviderDetails {
  const merged: Record<string, unknown> = { ...(fallback ?? {}), ...transaction };
  const bankCode = pickText(merged, ["bankCode", "bank_code", "bankId", "bank_id", "issuerCode", "issuerId"]);
  const bankName = pickText(merged, ["bankName", "bank_name", "issuerName", "partnerName", "walletName", "providerName"]);
  const paymentChannel = pickText(merged, ["paymentChannel", "payType", "paymentMethod", "methodName", "channelName", "channelCode"]);
  const accountMasked = pickText(merged, ["accountMasked", "maskedAccount", "cardNo", "accountNo", "buyerAccount", "payerAccount"]);
  const paidAt = parseEpayTime(merged.payTime ?? merged.paymentTime ?? merged.transTime ?? merged.paidAt);

  const meta: Record<string, unknown> = {};
  for (const key of EpayDisplayFieldAllowlist) {
    const val = merged[key];
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
      if (String(val).trim() !== "") meta[key] = val;
    }
  }

  return {
    bankCode,
    bankName,
    paymentChannel,
    accountMasked,
    paidAt,
    meta: Object.keys(meta).length > 0 ? meta : null,
  };
}

@Injectable()
export class PosService {
  constructor(private readonly db: DatabaseService, private readonly epay: EpayGateway) {}

  private assertSell(actor: SessionUser) {
    if (!actor.permissions.includes(Permission.PosSell))
      throw new ForbiddenException("Bạn không có quyền bán hàng.");
  }

  private assertWarehouse(actor: SessionUser, warehouseId: string) {
    if (!actor.warehouseIds.includes(warehouseId))
      throw new ForbiddenException("Bạn không được gán vào cửa hàng này.");
  }

  /** Sinh mã đơn hàng: SO-{mã kho/cửa hàng}-YYYYMMDD-NNNN. */
  private async nextCode(c: PoolClient, warehouseId: string, now: Date): Promise<string> {
    const warehouse = (await c.query(
      `SELECT code FROM sasco.warehouses WHERE id=$1`, [warehouseId]
    )).rows[0];
    if (!warehouse) throw new NotFoundException("Không tìm thấy kho/cửa hàng.");
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const prefix = `SO-${warehouse.code}-${dateStr}-`;
    // So khớp tiền tố chính xác vì mã kho có thể chứa dấu gạch dưới.
    // Tìm trên toàn hệ thống để vẫn tránh trùng khi mã kho được đổi/gán lại.
    const row = (await c.query(
      `SELECT code FROM sasco.sales_orders
       WHERE left(code, length($1))=$1 AND substring(code FROM $2::integer) ~ '^[0-9]+$'
       ORDER BY length(code) DESC, code DESC LIMIT 1`,
      [prefix, prefix.length + 1]
    )).rows[0];
    const seq = row ? BigInt(row.code.slice(prefix.length)) + 1n : 1n;
    return `${prefix}${String(seq).padStart(4, "0")}`;
  }

  async createOrder(actor: SessionUser, input: CreateOrderInput): Promise<SalesOrderView> {
    this.assertSell(actor);
    this.assertWarehouse(actor, input.warehouseId);
    return this.db.transaction(async c => {
      const now = new Date();
      const id = newEntityId();
      const code = await this.nextCode(c, input.warehouseId, now);
      const audit = insertAudit(14);
      await c.query(
        `INSERT INTO sasco.sales_orders (id, code, warehouse_id, cashier_id, status, currency, total_amount,
           passenger_name, passport_number, passport_expiry, nationality, date_of_birth, passenger_type,
           flight_number, flight_destination, ${audit.columns})
         VALUES ($1,$2,$3,$4,$5,'VND',0, $6,$7,$8::date,$9,$10::date,$11, $12,$13, ${audit.values})`,
        [id, code, input.warehouseId, actor.id, PosOrderStatus.Draft,
          input.passengerName ?? null, input.passportNumber ?? null, input.passportExpiry ?? null,
          input.nationality ?? null, input.dateOfBirth ?? null, input.passengerType ?? null,
          input.flightNumber ?? null, input.flightDestination ?? null, actor.id]
      );
      return this.getOrder(actor, id, c);
    });
  }

  private async expireStalePendingAttempts(client?: PoolClient) {
    const pool = client ?? this.db.pool;
    await pool.query(
      `UPDATE sasco.sales_payment_attempts
       SET status = 'failed',
           failure_reason = 'Quá thời gian chờ thanh toán (Timeout)',
           updated_at = now()
       WHERE status = 'pending' AND provider IS DISTINCT FROM $1 AND attempted_at < now() - interval '90 seconds'`, [EpayProvider.Name]
    );
  }

  async getOrder(actor: SessionUser, id: string, client?: PoolClient): Promise<SalesOrderView> {
    await this.expireStalePendingAttempts(client);
    const pool = client ?? this.db.pool;
    const row = (await pool.query(
      `SELECT o.*, w.name AS warehouse_name, u.name AS cashier_name
       FROM sasco.sales_orders o
       JOIN sasco.warehouses w ON w.id = o.warehouse_id
       JOIN sasco.users u ON u.id = o.cashier_id
       WHERE o.id = $1`, [id]
    )).rows[0];
    if (!row) throw new NotFoundException("Không tìm thấy đơn hàng.");
    if (!actor.warehouseIds.includes(row.warehouse_id))
      throw new ForbiddenException("Bạn không có quyền xem đơn này.");
    const lines = (await pool.query(
      `SELECT l.*,
              pr.image AS product_image,
              array_agg(t.epc ORDER BY t.epc) FILTER (WHERE t.epc IS NOT NULL) AS epcs,
              jsonb_agg(jsonb_build_object('epc', t.epc, 'status', t.status, 'tagId', t.id) ORDER BY t.epc)
                FILTER (WHERE t.epc IS NOT NULL) AS rfid_tags
       FROM sasco.sales_order_lines l
       LEFT JOIN sasco.skus k ON k.id = l.sku_id
       LEFT JOIN sasco.products pr ON pr.id = k.product_id
       LEFT JOIN sasco.sales_order_line_tags lt ON lt.line_id = l.id
       LEFT JOIN sasco.rfid_tags t ON t.id = lt.tag_id
       WHERE l.order_id = $1 GROUP BY l.id, pr.image ORDER BY l.created_at`, [id]
    )).rows;
    const payments = (await pool.query(
      `SELECT * FROM sasco.sales_payment_attempts WHERE order_id = $1 ORDER BY attempted_at DESC`, [id]
    )).rows;
    const purchaseCondition: PosPurchaseCondition | null =
      row.passenger_type === PosPassengerType.Departure || row.passenger_type === PosPassengerType.Transit
        ? {
            rule: PosPurchaseConditionRule.DepartureTransitUnlimited,
            unlimitedQuantity: true,
            unlimitedValue: true,
            blocked: false,
            destination: row.flight_destination ?? null,
          }
        : null;
    return {
      id: row.id, code: row.code, warehouseId: row.warehouse_id, warehouseName: row.warehouse_name,
      cashierId: row.cashier_id, cashierName: row.cashier_name, status: row.status,
      currency: row.currency, totalAmount: Number(row.total_amount), paidAt: row.paid_at,
      passengerName: row.passenger_name, passportNumber: row.passport_number,
      passportExpiry: row.passport_expiry ? (row.passport_expiry instanceof Date ? row.passport_expiry.toISOString().slice(0, 10) : String(row.passport_expiry).slice(0, 10)) : null,
      nationality: row.nationality,
      dateOfBirth: row.date_of_birth ? (row.date_of_birth instanceof Date ? row.date_of_birth.toISOString().slice(0, 10) : String(row.date_of_birth).slice(0, 10)) : null,
      passengerType: row.passenger_type, flightNumber: row.flight_number, flightDestination: row.flight_destination,
      purchaseCondition,
      sourceEventId: row.source_event_id, createdAt: row.created_at, updatedAt: row.updated_at,
      lines: lines.map((l: any) => ({
        id: l.id, orderId: l.order_id, skuId: l.sku_id, skuCode: l.sku_code, skuName: l.sku_name,
        unit: l.unit, quantity: l.quantity, unitPrice: Number(l.unit_price), lineTotal: Number(l.line_total),
        productImage: l.product_image ?? null,
        epcs: l.epcs ?? [], rfidTags: l.rfid_tags ?? []
      })),
      payments: payments.map((p: any) => ({
        id: p.id, orderId: p.order_id, method: p.method, amount: Number(p.amount), status: p.status,
        referenceCode: p.reference_code, failureReason: p.failure_reason, attemptedAt: p.attempted_at,
        provider: p.provider ?? null,
        providerStatus: p.provider_status !== null && p.provider_status !== undefined ? Number(p.provider_status) : null,
        providerOrderCode: p.provider_order_code ?? null,
        providerTransactionId: p.provider_transaction_id ?? null,
        qrCode: p.qr_code ?? null,
        paymentUrl: p.payment_url ?? null,
        qrExpiresAt: p.qr_expires_at ?? null,
        bankCode: p.provider_bank_code ?? null,
        bankName: p.provider_bank_name ?? null,
        paymentChannel: p.provider_payment_channel ?? null,
        accountMasked: p.provider_account_masked ?? null,
        providerPaidAt: p.provider_paid_at ?? null,
        providerMeta: p.provider_response ?? null,
        cardRead: readCardMetadata(p.provider_response),
      }))
    };
  }

  async scanEpcs(actor: SessionUser, orderId: string, input: ScanEpcsInput): Promise<ScannedEpcResult[]> {
    this.assertSell(actor);
    return this.db.transaction(async c => {
      const order = (await c.query(
        `SELECT * FROM sasco.sales_orders WHERE id=$1 FOR UPDATE`, [orderId]
      )).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (!actor.warehouseIds.includes(order.warehouse_id)) throw new ForbiddenException("Bạn không có quyền.");
      if (order.status !== PosOrderStatus.Draft && order.status !== PosOrderStatus.PendingPayment)
        throw new ConflictException("Đơn hàng đã thanh toán hoặc đã hủy.");

      // EPC đã có trong đơn
      const existingEpcs = new Set<string>((await c.query(
        `SELECT t.epc FROM sasco.sales_order_line_tags lt
         JOIN sasco.rfid_tags t ON t.id = lt.tag_id
         JOIN sasco.sales_order_lines l ON l.id = lt.line_id
         WHERE l.order_id = $1`, [orderId]
      )).rows.map((r: any) => r.epc as string));

      const results: ScannedEpcResult[] = [];
      const toAdd: { tagId: string; skuId: string; skuCode: string; skuName: string; unit: string | null; unitPrice: number; epc: string }[] = [];

      for (const epc of [...new Set(input.epcs)]) {
        const tag = (await c.query(
          `SELECT t.id, t.sku_id, t.status, t.warehouse_id, k.code AS sku_code, k.name AS sku_name, k.price, pr.unit, pr.image AS product_image
           FROM sasco.rfid_tags t
           LEFT JOIN sasco.skus k ON k.id = t.sku_id
           LEFT JOIN sasco.products pr ON pr.id = k.product_id
           WHERE t.epc = $1`, [epc]
        )).rows[0];
        if (!tag) {
          results.push({ epc, status: PosScanStatus.Rejected, reason: "Mã RFID chưa được đăng ký trong hệ thống" }); continue;
        }
        if (!tag.sku_id) {
          results.push({ epc, status: PosScanStatus.Rejected, tagId: tag.id, tagStatus: tag.status as RfidStatusValue, reason: "Thẻ RFID chưa được gán sản phẩm / SKU" }); continue;
        }
        const itemInfo = {
          skuId: tag.sku_id,
          skuCode: tag.sku_code,
          skuName: tag.sku_name,
          unit: tag.unit ?? null,
          unitPrice: Number(tag.price ?? 0),
          productImage: tag.product_image ?? null,
          tagId: tag.id,
          tagStatus: tag.status as RfidStatusValue,
          warehouseId: tag.warehouse_id as string | null,
        };
        if (existingEpcs.has(epc)) {
          results.push({ epc, ...itemInfo, status: PosScanStatus.Rejected, reason: "Mã tem này đã có trong đơn hàng" }); continue;
        }

        const inOtherDraft = (await c.query(
          `SELECT o.code FROM sasco.sales_order_line_tags lt
           JOIN sasco.sales_order_lines l ON l.id = lt.line_id
           JOIN sasco.sales_orders o ON o.id = l.order_id
           WHERE lt.tag_id = $1 AND o.id <> $2 AND o.status IN ('draft', 'pending_payment')
           LIMIT 1`, [tag.id, orderId]
        )).rows[0];
        if (inOtherDraft) {
          results.push({ epc, ...itemInfo, status: PosScanStatus.Rejected, reason: `Mã tem đang nằm trong đơn lưu nháp ${inOtherDraft.code}` });
          continue;
        }
        if (tag.status !== RfidStatus.OnShelf) {
          const reasonByStatus: Record<string, string> = {
            [RfidStatus.Created]: "Hàng mới khởi tạo tem, chưa làm thủ tục nhập kho",
            [RfidStatus.InStock]: "Hàng đang trong kho, chưa được đưa lên kệ bán (Trên kệ/Chưa bán)",
            [RfidStatus.Sold]: "Mã tem này đã được bán trước đó",
            [RfidStatus.Lost]: "Mã tem này đang bị ghi nhận thất lạc",
            [RfidStatus.Void]: "Mã tem này đã bị hủy hoặc ngưng sử dụng",
          };
          results.push({ epc, ...itemInfo, status: PosScanStatus.Rejected, reason: reasonByStatus[tag.status] ?? "Trạng thái tem không hợp lệ để bán" }); continue;
        }
        if (tag.warehouse_id !== order.warehouse_id) {
          results.push({ epc, ...itemInfo, status: PosScanStatus.Rejected, reason: "Sản phẩm thuộc cửa hàng khác, không bán được tại đây" }); continue;
        }
        if (!tag.price) {
          results.push({ epc, ...itemInfo, status: PosScanStatus.Rejected, reason: `SKU ${tag.sku_code} chưa có giá bán. Cập nhật giá bán của SKU rồi quét lại.` }); continue;
        }

        // Kiểm tra tồn kho sản phẩm: Nếu đã có sổ kho và số tồn <= 0 thì chặn bán
        const balance = (await c.query(
          `SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id = $1 AND sku_id = $2`,
          [order.warehouse_id, tag.sku_id]
        )).rows[0];

        if (balance && Number(balance.quantity) <= 0) {
          results.push({
            epc,
            ...itemInfo,
            status: PosScanStatus.Rejected,
            reason: `Sản phẩm này đã hết hàng tồn kho, không thể bán thêm.`
          });
          continue;
        }

        existingEpcs.add(epc);
        toAdd.push({ tagId: tag.id, skuId: tag.sku_id, skuCode: tag.sku_code, skuName: tag.sku_name, unit: tag.unit ?? null, unitPrice: Number(tag.price), epc });
        results.push({ epc, ...itemInfo, status: PosScanStatus.Accepted });
      }

      if (toAdd.length > 0) {
        // Gom theo SKU, upsert vào lines
        const bySkuId = new Map<string, typeof toAdd>();
        for (const item of toAdd) {
          if (!bySkuId.has(item.skuId)) bySkuId.set(item.skuId, []);
          bySkuId.get(item.skuId)!.push(item);
        }
        for (const [skuId, items] of bySkuId) {
          const first = items[0];
          const existLine = (await c.query(
            `SELECT id, quantity, unit_price FROM sasco.sales_order_lines WHERE order_id=$1 AND sku_id=$2`, [orderId, skuId]
          )).rows[0];
          let lineId: string;
          if (existLine) {
            lineId = existLine.id;
            const newQty = existLine.quantity + items.length;
            const newTotal = newQty * Number(existLine.unit_price);
            await c.query(
              `UPDATE sasco.sales_order_lines SET quantity=$2, line_total=$3, ${updateAudit(4)} WHERE id=$1`,
              [lineId, newQty, newTotal, actor.id]
            );
          } else {
            lineId = newEntityId();
            const lineTotal = first.unitPrice * items.length;
            await c.query(
              `INSERT INTO sasco.sales_order_lines (id, order_id, sku_id, sku_code, sku_name, unit, quantity, unit_price, line_total, created_by, updated_by)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)`,
              [lineId, orderId, skuId, first.skuCode, first.skuName, first.unit, items.length, first.unitPrice, first.unitPrice * items.length, actor.id]
            );
          }
          for (const item of items) {
            await c.query(
              `INSERT INTO sasco.sales_order_line_tags (line_id, tag_id, epc) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
              [lineId, item.tagId, item.epc]
            );
          }
        }
        // Cập nhật tổng tiền
        await c.query(
          `UPDATE sasco.sales_orders SET total_amount = (SELECT COALESCE(SUM(line_total),0) FROM sasco.sales_order_lines WHERE order_id=$1), ${updateAudit(2)} WHERE id=$1`,
          [orderId, actor.id]
        );
      }
      return results;
    });
  }

  async removeItem(actor: SessionUser, orderId: string, tagId: string): Promise<SalesOrderView> {
    this.assertSell(actor);
    return this.db.transaction(async c => {
      const order = (await c.query(`SELECT * FROM sasco.sales_orders WHERE id=$1 FOR UPDATE`, [orderId])).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (!actor.warehouseIds.includes(order.warehouse_id)) throw new ForbiddenException("Bạn không có quyền.");
      if (order.status !== PosOrderStatus.Draft && order.status !== PosOrderStatus.PendingPayment)
        throw new ConflictException("Đơn hàng đã thanh toán hoặc đã hủy.");

      const line = (await c.query(
        `SELECT l.id, l.quantity FROM sasco.sales_order_lines l
         JOIN sasco.sales_order_line_tags lt ON lt.line_id=l.id
         WHERE l.order_id=$1 AND lt.tag_id=$2 FOR UPDATE OF l`,
        [orderId, tagId]
      )).rows[0];
      if (!line) throw new NotFoundException("Không tìm thấy sản phẩm trong đơn hàng.");

      await c.query(`DELETE FROM sasco.sales_order_line_tags WHERE line_id=$1 AND tag_id=$2`, [line.id, tagId]);
      if (line.quantity <= 1) {
        await c.query(`DELETE FROM sasco.sales_order_lines WHERE id=$1`, [line.id]);
      } else {
        const remainingQuantity = line.quantity - 1;
        await c.query(
          `UPDATE sasco.sales_order_lines SET quantity=$2, line_total=$2 * unit_price, ${updateAudit(3)} WHERE id=$1`,
          [line.id, remainingQuantity, actor.id]
        );
      }
      await c.query(
        `UPDATE sasco.sales_payment_attempts SET status=$2, ${updateAudit(3)} WHERE order_id=$1 AND status=$4`,
        [orderId, PosPaymentStatus.Cancelled, actor.id, PosPaymentStatus.Pending]
      );
      await c.query(
        `UPDATE sasco.sales_orders SET status=$2, total_amount=(SELECT COALESCE(SUM(line_total),0) FROM sasco.sales_order_lines WHERE order_id=$1), ${updateAudit(3)} WHERE id=$1`,
        [orderId, PosOrderStatus.Draft, actor.id]
      );
      return this.getOrder(actor, orderId, c);
    });
  }

  async startPayment(actor: SessionUser, orderId: string, input: StartPaymentInput): Promise<{ attemptId: string; amount: number; method: string; qrData?: string; paymentUrl?: string; expiresAt?: string }> {
    this.assertSell(actor);
    const pending = await this.db.transaction(async c => {
      const order = (await c.query(`SELECT * FROM sasco.sales_orders WHERE id=$1 FOR UPDATE`, [orderId])).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (!actor.warehouseIds.includes(order.warehouse_id)) throw new ForbiddenException("Bạn không có quyền.");
      if (order.status === PosOrderStatus.Paid) throw new ConflictException("Đơn đã thanh toán.");
      if (order.status === PosOrderStatus.Cancelled) throw new ConflictException("Đơn đã hủy.");
      if (Number(order.total_amount) <= 0) throw new BadRequestException("Đơn hàng chưa có sản phẩm.");

      await c.query(`UPDATE sasco.sales_orders SET status=$2, ${updateAudit(3)} WHERE id=$1`, [orderId, PosOrderStatus.PendingPayment, actor.id]);
      await c.query(
        `UPDATE sasco.sales_payment_attempts
         SET status = 'cancelled',
             failure_reason = 'Hủy để tạo lần thanh toán mới',
             ${updateAudit(2)}
         WHERE order_id = $1 AND status = 'pending'`,
        [orderId, actor.id]
      );
      const attemptId = newEntityId();
      const amount = Number(order.total_amount);
      await c.query(
        `INSERT INTO sasco.sales_payment_attempts (id, order_id, method, payment_method, amount, status, created_by, updated_by)
         VALUES ($1,$2,$3,$3,$4,'pending',$5,$5)`,
        [attemptId, orderId, input.method, amount, actor.id]
      );
      return { attemptId, amount, method: input.method, order };
    });
    if (input.method !== PosPaymentMethod.Qr) return { attemptId: pending.attemptId, amount: pending.amount, method: pending.method };
    try {
      const lines = (await this.db.pool.query(
        `SELECT sku_code, sku_name, quantity, unit_price FROM sasco.sales_order_lines WHERE order_id=$1 ORDER BY created_at`, [orderId]
      )).rows;
      const returnUrl = this.requiredEpayUrl("EPAY_RETURN_URL");
      const cancelUrl = process.env.EPAY_CANCEL_URL?.trim() || returnUrl;
      const againUrl = process.env.EPAY_AGAIN_URL?.trim() || returnUrl;
      const providerOrderCode = `${pending.order.code}-${pending.attemptId.slice(0, 8)}`;
      const response = await this.epay.createQrOrder({ ...pending.order, code: providerOrderCode }, lines, { returnUrl, cancelUrl, againUrl });
      const configuredLimit = Number(process.env.EPAY_TIME_LIMIT_MINUTES || 15);
      const timeLimit = Number(response.timeLimit || configuredLimit || 15);
      const qrExpire = Number(response.qrExpire || 0);
      const expiryMinutes = qrExpire > 0 ? Math.min(qrExpire, timeLimit) : timeLimit;
      const expiresAt = new Date(Date.now() + expiryMinutes * 60_000);
      await this.db.pool.query(
        `UPDATE sasco.sales_payment_attempts
         SET provider=$9, provider_order_code=$2, provider_transaction_id=$3,
             payment_url=$4, qr_code=$5, qr_expires_at=$6, provider_status=$7, reference_code=$3,
             updated_at=now()
         WHERE id=$1 AND status=$8`,
        [pending.attemptId, providerOrderCode, response.transId ?? null, response.paymentUrl ?? null,
          response.qrCode ?? null, expiresAt, EpayPaymentStatus.Unpaid, PosPaymentStatus.Pending, EpayProvider.Name]
      );
      const saved = await this.db.pool.query("SELECT 1 FROM sasco.sales_payment_attempts WHERE id=$1 AND provider=$2", [pending.attemptId, EpayProvider.Name]);
      if (!saved.rowCount) throw new ConflictException("Giao dịch đã thay đổi trước khi lưu mã QR.");
      return { attemptId: pending.attemptId, amount: pending.amount, method: pending.method,
        qrData: response.qrCode || undefined, paymentUrl: response.paymentUrl || undefined, expiresAt: expiresAt.toISOString() };
    } catch (error) {
      await this.db.transaction(async c => {
        await c.query(`UPDATE sasco.sales_payment_attempts SET status=$2, failure_reason=$3, updated_at=now() WHERE id=$1 AND status=$4`,
          [pending.attemptId, PosPaymentStatus.Failed, error instanceof Error ? error.message.slice(0, 190) : "Không tạo được QR EPAY", PosPaymentStatus.Pending]);
        await c.query(`UPDATE sasco.sales_orders SET status=$2, updated_at=now() WHERE id=$1 AND status=$3`, [orderId, PosOrderStatus.Draft, PosOrderStatus.PendingPayment]);
      });
      throw error;
    }
  }

  private requiredEpayUrl(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) throw new BadRequestException(`Chưa cấu hình ${name}.`);
    try {
      const url = new URL(value);
      const isLocalUatReturn = process.env.EPAY_ENV === EpayEnvironment.Uat
        && url.protocol === "http:" && EpayLoopbackHosts.has(url.hostname);
      const uatHttpHosts = new Set((process.env[EpayRuntimeConfigKey.UatHttpReturnHosts] ?? "")
        .split(",").map(host => host.trim().toLowerCase()).filter(Boolean));
      const isConfiguredUatHttpReturn = process.env.EPAY_ENV === EpayEnvironment.Uat
        && url.protocol === "http:" && uatHttpHosts.has(url.hostname.toLowerCase());
      if (url.protocol !== "https:" && !isLocalUatReturn && !isConfiguredUatHttpReturn)
        throw new Error("invalid");
      return value;
    } catch { throw new BadRequestException(`${name} cần là HTTPS; HTTP chỉ được dùng với localhost hoặc host đã cấu hình cho UAT.`); }
  }

  async checkEpayPayment(actor: SessionUser, orderId: string, attemptId: string): Promise<SalesOrderView> {
    this.assertSell(actor);
    const attempt = (await this.db.pool.query(
      `SELECT p.provider_order_code, o.code FROM sasco.sales_payment_attempts p JOIN sasco.sales_orders o ON o.id=p.order_id
       WHERE p.id=$1 AND p.order_id=$2 AND p.provider=$4 AND o.warehouse_id=ANY($3::uuid[])`,
      [attemptId, orderId, actor.warehouseIds, EpayProvider.Name]
    )).rows[0];
    if (!attempt) throw new NotFoundException("Không tìm thấy giao dịch EPAY.");
    const transactions = await this.epay.checkOrder(attempt.provider_order_code ?? attempt.code);
    const transaction = transactions.find(item => item.orderCode === (attempt.provider_order_code ?? attempt.code));
    if (transaction) {
      await this.applyEpayResult(
        transaction.orderCode,
        transaction.transCode,
        Number(transaction.totalAmount),
        Number(transaction.transStatus),
        extractEpayProviderDetails(transaction),
      );
    }
    return this.getOrder(actor, orderId);
  }

  async receiveEpayIpn(payload: Record<string, any>): Promise<{ accepted: true }> {
    if (!payload.orderCode || !payload.transCode || !Number.isFinite(Number(payload.transStatus)))
      throw new BadRequestException("Thông báo thanh toán EPAY thiếu thông tin giao dịch.");
    // IPN v2.4 does not carry an amount. Confirm the signed notice with EPAY's status API
    // before applying stock and payment changes.
    const transactions = await this.epay.checkOrder(String(payload.orderCode));
    const transaction = transactions.find(item => item.transCode === String(payload.transCode));
    if (!transaction) throw new BadRequestException("Không tìm thấy giao dịch EPAY tương ứng với thông báo.");
    await this.applyEpayResult(
      transaction.orderCode,
      transaction.transCode,
      Number(transaction.totalAmount),
      Number(transaction.transStatus),
      extractEpayProviderDetails(transaction, payload),
    );
    return { accepted: true };
  }

  private async applyEpayResult(
    orderCode: string,
    transactionCode: string,
    amount: number,
    providerStatus: number,
    details?: EpayProviderDetails,
  ) {
    await this.db.transaction(async c => {
      const order = (await c.query(
        `SELECT o.* FROM sasco.sales_orders o
         JOIN sasco.sales_payment_attempts p ON p.order_id=o.id
         WHERE p.provider_order_code=$1 AND p.provider=$2 FOR UPDATE OF o`, [orderCode, EpayProvider.Name]
      )).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng EPAY.");
      const attempt = (await c.query(`SELECT * FROM sasco.sales_payment_attempts WHERE order_id=$1 AND provider=$2 AND provider_order_code=$3 FOR UPDATE`, [order.id, EpayProvider.Name, orderCode])).rows[0];
      if (!attempt) throw new NotFoundException("Không tìm thấy lần thanh toán EPAY.");
      if (providerStatus === EpayPaymentStatus.Paid) {
        if (Math.round(Number(attempt.amount)) !== Math.round(amount)) throw new ConflictException("Số tiền IPN không khớp với đơn POS.");
        if (order.status === PosOrderStatus.Paid) return;
        if (attempt.status !== PosPaymentStatus.Pending) return;
        const epcs = (await c.query(
          `SELECT t.epc FROM sasco.sales_order_line_tags lt JOIN sasco.rfid_tags t ON t.id=lt.tag_id
           JOIN sasco.sales_order_lines l ON l.id=lt.line_id WHERE l.order_id=$1`, [order.id]
        )).rows.map((row: any) => row.epc as string);
        const existing = (await c.query(`SELECT id FROM sasco.inventory_source_events WHERE source_system=$1 AND source_id=$2`, [PosSourceSystem, order.code])).rows[0];
        const sourceEventId = existing?.id ?? (await this._recordSaleInternal(c, { id: order.cashier_id }, {
          warehouseId: order.warehouse_id, documentCode: order.code, epcs,
        })).id;
        await c.query(
          `UPDATE sasco.sales_payment_attempts
           SET status=$2, reference_code=$3, transaction_reference=$3, provider_transaction_id=$3, provider_status=$4,
               provider_bank_code=COALESCE($5, provider_bank_code),
               provider_bank_name=COALESCE($6, provider_bank_name),
               provider_payment_channel=COALESCE($7, provider_payment_channel),
               provider_account_masked=COALESCE($8, provider_account_masked),
               provider_paid_at=COALESCE($9, provider_paid_at, now()),
               provider_response=COALESCE($10::jsonb, provider_response)
           WHERE id=$1`,
          [
            attempt.id, PosPaymentStatus.Success, transactionCode, providerStatus,
            details?.bankCode ?? null, details?.bankName ?? null, details?.paymentChannel ?? null,
            details?.accountMasked ?? null, details?.paidAt ?? null,
            details?.meta ? JSON.stringify(details.meta) : null,
          ]
        );
        await c.query(`UPDATE sasco.sales_orders SET status=$2, paid_at=COALESCE(paid_at,now()), source_event_id=$3 WHERE id=$1`,
          [order.id, PosOrderStatus.Paid, sourceEventId]);
        return;
      }
      if ([EpayPaymentStatus.Failed, EpayPaymentStatus.Cancelled].includes(providerStatus as any) && attempt.status === PosPaymentStatus.Pending) {
        await c.query(
          `UPDATE sasco.sales_payment_attempts
           SET status=$2, provider_status=$3, failure_reason=$4,
               provider_bank_code=COALESCE($5, provider_bank_code),
               provider_bank_name=COALESCE($6, provider_bank_name),
               provider_payment_channel=COALESCE($7, provider_payment_channel),
               provider_response=COALESCE($8::jsonb, provider_response)
           WHERE id=$1`,
          [
            attempt.id,
            providerStatus === EpayPaymentStatus.Cancelled ? PosPaymentStatus.Cancelled : PosPaymentStatus.Failed,
            providerStatus,
            providerStatus === EpayPaymentStatus.Cancelled ? "Khách đã hủy thanh toán" : "EPAY từ chối thanh toán",
            details?.bankCode ?? null, details?.bankName ?? null, details?.paymentChannel ?? null,
            details?.meta ? JSON.stringify(details.meta) : null,
          ]
        );
        await c.query(`UPDATE sasco.sales_orders SET status=$2 WHERE id=$1 AND status=$3`, [order.id, PosOrderStatus.Draft, PosOrderStatus.PendingPayment]);
      } else {
        await c.query(
          `UPDATE sasco.sales_payment_attempts
           SET provider_status=$2,
               provider_bank_code=COALESCE($3, provider_bank_code),
               provider_bank_name=COALESCE($4, provider_bank_name),
               provider_payment_channel=COALESCE($5, provider_payment_channel),
               provider_response=COALESCE($6::jsonb, provider_response)
           WHERE id=$1`,
          [
            attempt.id, providerStatus,
            details?.bankCode ?? null, details?.bankName ?? null, details?.paymentChannel ?? null,
            details?.meta ? JSON.stringify(details.meta) : null,
          ]
        );
      }
    });
  }

  async simulatePayment(actor: SessionUser, orderId: string, attemptId: string, input: SimulatePaymentInput): Promise<SalesOrderView & { isSimulated: true }> {
    this.assertSell(actor);
    return this.db.transaction(async c => {
      const order = (await c.query(`SELECT * FROM sasco.sales_orders WHERE id=$1 FOR UPDATE`, [orderId])).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (!actor.warehouseIds.includes(order.warehouse_id)) throw new ForbiddenException("Bạn không có quyền.");
      if (order.status === PosOrderStatus.Paid) throw new ConflictException("Đơn đã thanh toán rồi.");
      if (order.status === PosOrderStatus.Cancelled) throw new ConflictException("Đơn đã hủy.");

      const attempt = (await c.query(`SELECT * FROM sasco.sales_payment_attempts WHERE id=$1 AND order_id=$2 FOR UPDATE`, [attemptId, orderId])).rows[0];
      if (!attempt) throw new NotFoundException("Không tìm thấy lần thử thanh toán.");
      if (attempt.method === PosPaymentMethod.Qr) throw new ConflictException("Thanh toán QR được xác nhận từ EPAY, không thể xác nhận thủ công.");
      if (attempt.status !== PosPaymentStatus.Pending) throw new ConflictException("Lần thử này đã xử lý.");

      if (input.cardRead) {
        await c.query(
          `UPDATE sasco.sales_payment_attempts
           SET provider_account_masked=$2, provider_payment_channel=$3,
               provider_response=COALESCE(provider_response, '{}'::jsonb) || $4::jsonb
           WHERE id=$1`,
          [attemptId, input.cardRead.maskedPan ?? null, input.cardRead.entryMode,
            JSON.stringify({ [PosCardMetadataKey.CardRead]: input.cardRead, [PosCardMetadataKey.Simulated]: true })],
        );
      }

      if (!input.success) {
        await c.query(
          `UPDATE sasco.sales_payment_attempts SET status='failed', failure_reason=$2, ${updateAudit(3)} WHERE id=$1`,
          [attemptId, input.failureReason ?? "Thanh toán thất bại", actor.id]
        );
        await c.query(`UPDATE sasco.sales_orders SET status=$2, ${updateAudit(3)} WHERE id=$1`, [orderId, PosOrderStatus.Draft, actor.id]);
        return { ...(await this.getOrder(actor, orderId, c)), isSimulated: true as const };
      }

      const refCode = `SIM-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      await c.query(
        `UPDATE sasco.sales_payment_attempts SET status='success', reference_code=$2, transaction_reference=$2, ${updateAudit(3)} WHERE id=$1`,
        [attemptId, refCode, actor.id]
      );

      const epcs = (await c.query(
        `SELECT t.epc FROM sasco.sales_order_line_tags lt
         JOIN sasco.rfid_tags t ON t.id = lt.tag_id
         JOIN sasco.sales_order_lines l ON l.id = lt.line_id
         WHERE l.order_id = $1`, [orderId]
      )).rows.map((r: any) => r.epc as string);

      const docCode = order.code as string;
      const existing = (await c.query(
        `SELECT id FROM sasco.inventory_source_events WHERE source_system=$1 AND source_id=$2`,
        [PosSourceSystem, docCode]
      )).rows[0];

      let sourceEventId: string;
      if (existing) {
        sourceEventId = existing.id;
      } else {
        const result = await this._recordSaleInternal(c, actor, {
          warehouseId: order.warehouse_id,
          documentCode: docCode,
          epcs,
        });
        sourceEventId = result.id;
      }

      await c.query(
        `UPDATE sasco.sales_orders SET status='paid', paid_at=now(), source_event_id=$2, ${updateAudit(3)} WHERE id=$1`,
        [orderId, sourceEventId, actor.id]
      );
      return { ...(await this.getOrder(actor, orderId, c)), isSimulated: true as const };
    });
  }

  /** Ghi nhận bán nội bộ — không check permission audits.integrate, không chặn khi đang kiểm kê. */
  private async _recordSaleInternal(
    c: PoolClient,
    actor: Pick<SessionUser, "id">,
    input: { warehouseId: string; documentCode: string; epcs: string[] }
  ): Promise<{ id: string }> {
    const epcs = [...new Set(input.epcs)].sort();
    if (!(await c.query("SELECT 1 FROM sasco.warehouses WHERE id=$1 AND active FOR UPDATE", [input.warehouseId])).rowCount)
      throw new BadRequestException("Kho không hoạt động.");
    const effective: string = (await c.query("SELECT clock_timestamp()::text AS effective")).rows[0].effective;
    const normalized = { warehouseId: input.warehouseId, documentCode: input.documentCode, effectiveAt: effective, epcs };
    const hash = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");

    // Khóa và xác thực tags
    const tags = (await c.query(
      `SELECT t.*, l.area_id, l.warehouse_id AS last_warehouse_id
       FROM sasco.rfid_tags t
       LEFT JOIN sasco.inventory_tag_locations l ON l.tag_id = t.id
       WHERE t.epc = ANY($1::text[]) ORDER BY t.id FOR UPDATE OF t`, [epcs]
    )).rows;
    if (tags.length !== epcs.length) throw new BadRequestException("Có EPC chưa được đăng ký.");
    for (const tag of tags) {
      if (tag.status !== RfidStatus.OnShelf || tag.warehouse_id !== input.warehouseId)
        throw new ConflictException(`EPC ${tag.epc} không ở trạng thái Trên kệ/Chưa bán để thanh toán.`);
    }

    const event = await insertRecord(c, Table.Sources, {
      warehouse_id: input.warehouseId, area_id: null,
      source_system: PosSourceSystem, source_id: input.documentCode, payload_hash: hash,
      bucket: Bucket.Sale, document_code: input.documentCode,
      effective_at: effective, counter_code: null
    }, actor.id);

    const skus = [...new Set(tags.map((t: any) => t.sku_id as string))];
    for (const sku of skus) {
      const group = tags.filter((t: any) => t.sku_id === sku);
      const before = Number((await c.query(
        "SELECT count(*) FROM sasco.rfid_tags WHERE warehouse_id=$1 AND sku_id=$2 AND status=ANY($3::text[])",
        [input.warehouseId, sku, [RfidStatus.InStock, RfidStatus.OnShelf]]
      )).rows[0].count);
      const balanceRow = (await c.query(
        "SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2 FOR UPDATE",
        [input.warehouseId, sku]
      )).rows[0];
      const currentBalance = balanceRow ? Number(balanceRow.quantity) : before;
      const delta = -group.length;
      const newBalance = Math.max(0, currentBalance + delta);
      const movement = await insertRecord(c, Table.Ledger, {
        warehouse_id: input.warehouseId, sku_id: sku, type: Ledger.Issue,
        quantity_change: delta, quantity_after: newBalance,
        ref_type: Bucket.Sale, ref_id: event.id, effective_at: effective, note: input.documentCode
      }, actor.id);
      await c.query(
        `INSERT INTO sasco.inventory_balances(warehouse_id,sku_id,quantity,last_movement_at,created_by,updated_by)
         VALUES ($1,$2,$3,$4,$5,$5)
         ON CONFLICT(warehouse_id,sku_id) DO UPDATE SET quantity=excluded.quantity,last_movement_at=excluded.last_movement_at,updated_by=$5`,
        [input.warehouseId, sku, newBalance, effective, actor.id]
      );
      for (const tag of group) {
        await c.query(
          `INSERT INTO sasco.inventory_movement_tag_links(movement_id,tag_id,area_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [movement.id, tag.id, tag.area_id]
        );
        await c.query(
          `INSERT INTO sasco.inventory_tag_locations(tag_id,warehouse_id,area_id,last_seen_at,device_code,created_by,updated_by)
           VALUES ($1,$2,$3,$4,$5,$6,$6)
           ON CONFLICT(tag_id) DO UPDATE SET warehouse_id=excluded.warehouse_id, area_id=excluded.area_id,
           last_seen_at=excluded.last_seen_at, device_code=excluded.device_code, updated_by=$6`,
          [tag.id, input.warehouseId, tag.area_id, effective, PosSourceSystem, actor.id]
        );
        await c.query(
          `UPDATE sasco.rfid_tags SET status=$2, warehouse_id=NULL, ${updateAudit(3)} WHERE id=$1`,
          [tag.id, RfidStatus.Sold, actor.id]
        );
      }
    }
    return { id: event.id };
  }

  async cancelOrder(actor: SessionUser, orderId: string): Promise<SalesOrderView> {
    this.assertSell(actor);
    return this.db.transaction(async c => {
      const order = (await c.query(`SELECT * FROM sasco.sales_orders WHERE id=$1 FOR UPDATE`, [orderId])).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (!actor.warehouseIds.includes(order.warehouse_id)) throw new ForbiddenException("Bạn không có quyền.");
      if (order.status === PosOrderStatus.Paid) throw new ConflictException("Đơn đã thanh toán, không thể hủy.");
      await c.query(`UPDATE sasco.sales_orders SET status='cancelled', ${updateAudit(2)} WHERE id=$1`, [orderId, actor.id]);
      await c.query(
        `UPDATE sasco.sales_payment_attempts
         SET status='cancelled', failure_reason='Hủy theo đơn hàng', ${updateAudit(2)}
         WHERE order_id=$1 AND status='pending'`,
        [orderId, actor.id]
      );
      return this.getOrder(actor, orderId, c);
    });
  }

  async holdOrder(actor: SessionUser, orderId: string): Promise<SalesOrderView> {
    this.assertSell(actor);
    return this.db.transaction(async c => {
      const order = (await c.query(`SELECT * FROM sasco.sales_orders WHERE id=$1 FOR UPDATE`, [orderId])).rows[0];
      if (!order) throw new NotFoundException("Không tìm thấy đơn hàng.");
      if (!actor.warehouseIds.includes(order.warehouse_id)) throw new ForbiddenException("Bạn không có quyền.");
      if (order.status === PosOrderStatus.Paid) throw new ConflictException("Đơn đã thanh toán, không thể lưu nháp.");
      if (order.status === PosOrderStatus.Cancelled) throw new ConflictException("Đơn đã hủy, không thể lưu nháp.");
      await c.query(`UPDATE sasco.sales_orders SET status=$2, ${updateAudit(3)} WHERE id=$1`, [orderId, PosOrderStatus.Draft, actor.id]);
      await c.query(
        `UPDATE sasco.sales_payment_attempts
         SET status='cancelled', failure_reason='Tạm hoãn đơn để lưu nháp', ${updateAudit(2)}
         WHERE order_id=$1 AND status='pending'`,
        [orderId, actor.id]
      );
      return this.getOrder(actor, orderId, c);
    });
  }

  async getReceipt(actor: SessionUser, orderId: string): Promise<SalesOrderView & { isSimulated: true }> {
    this.assertSell(actor);
    const order = await this.getOrder(actor, orderId);
    if (order.status !== PosOrderStatus.Paid) throw new BadRequestException("Đơn chưa thanh toán.");
    return { ...order, isSimulated: true as const };
  }

  async listOrders(actor: SessionUser, query: PosOrderListQuery): Promise<Page<any>> {
    this.assertSell(actor);
    await this.expireStalePendingAttempts();
    const values: unknown[] = [actor.warehouseIds];
    const where = ["o.warehouse_id = ANY($1::uuid[])"];
    const add = (sql: string, val: unknown) => {
      values.push(val);
      where.push(sql.replace("?", `$${values.length}`));
    };
    if (query.warehouseId) add("o.warehouse_id = ?", query.warehouseId);
    if (query.status) add("o.status = ?", query.status);
    if (query.q) add("(o.code ILIKE ? OR o.passenger_name ILIKE ? OR o.passport_number ILIKE ? OR o.flight_number ILIKE ?)", likeContains(query.q));

    const clause = where.join(" AND ");
    const countSql = `SELECT count(*) FROM sasco.sales_orders o WHERE ${clause}`;
    const total = Number((await this.db.pool.query(countSql, values)).rows[0].count);

    const sortable: Record<string, string> = {
      code: "o.code",
      createdAt: "o.created_at",
      updatedAt: "o.updated_at",
      paidAt: "o.paid_at",
      totalAmount: "o.total_amount",
      status: "o.status",
    };
    const orderSql = orderBy(query.sorting, sortable, "o.created_at DESC");

    const sql = `
      SELECT o.id, o.code, o.warehouse_id AS "warehouseId", w.name AS "warehouseName",
        o.cashier_id AS "cashierId", u.name AS "cashierName", o.status, o.currency,
        o.total_amount::float8 AS "totalAmount", o.paid_at AS "paidAt",
        o.passenger_name AS "passengerName", o.passport_number AS "passportNumber",
        o.passport_expiry AS "passportExpiry", o.nationality, o.date_of_birth AS "dateOfBirth",
        o.passenger_type AS "passengerType", o.flight_number AS "flightNumber",
        o.flight_destination AS "flightDestination", o.source_event_id AS "sourceEventId",
        o.created_at AS "createdAt", o.updated_at AS "updatedAt",
        (SELECT count(*) FROM sasco.sales_order_lines WHERE order_id = o.id)::int AS "lineCount",
        (SELECT COALESCE(sum(quantity), 0) FROM sasco.sales_order_lines WHERE order_id = o.id)::int AS "itemCount"
      FROM sasco.sales_orders o
      JOIN sasco.warehouses w ON w.id = o.warehouse_id
      JOIN sasco.users u ON u.id = o.cashier_id
      WHERE ${clause}
      ORDER BY ${orderSql}
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `;
    const rows = (await this.db.pool.query(sql, [...values, query.pageSize, offsetOf(query.page, query.pageSize)])).rows;
    return { items: rows, total, page: query.page, pageSize: query.pageSize };
  }

  async listPayments(actor: SessionUser, query: PosPaymentListQuery): Promise<Page<any>> {
    this.assertSell(actor);
    await this.expireStalePendingAttempts();
    const values: unknown[] = [actor.warehouseIds];
    const where = ["o.warehouse_id = ANY($1::uuid[])"];
    const add = (sql: string, val: unknown) => {
      values.push(val);
      where.push(sql.replace("?", `$${values.length}`));
    };
    if (query.warehouseId) add("o.warehouse_id = ?", query.warehouseId);
    if (query.orderId) add("p.order_id = ?", query.orderId);
    if (query.method) add("p.method = ?", query.method);
    if (query.status) add("p.status = ?", query.status);
    if (query.q) add("(o.code ILIKE ? OR p.reference_code ILIKE ? OR p.failure_reason ILIKE ?)", likeContains(query.q));

    const clause = where.join(" AND ");
    const countSql = `
      SELECT count(*)
      FROM sasco.sales_payment_attempts p
      JOIN sasco.sales_orders o ON o.id = p.order_id
      WHERE ${clause}
    `;
    const total = Number((await this.db.pool.query(countSql, values)).rows[0].count);

    const sortable: Record<string, string> = {
      attemptedAt: "p.attempted_at",
      amount: "p.amount",
      status: "p.status",
      method: "p.method",
    };
    const orderSql = orderBy(query.sorting, sortable, "p.attempted_at DESC");

    const sql = `
      SELECT p.id, p.order_id AS "orderId", o.code AS "orderCode", o.warehouse_id AS "warehouseId",
        w.name AS "warehouseName", p.method, p.amount::float8 AS "amount", p.status,
        p.reference_code AS "referenceCode", p.failure_reason AS "failureReason",
        p.attempted_at AS "attemptedAt", u.name AS "cashierName",
        p.provider, p.provider_status AS "providerStatus",
        p.provider_bank_code AS "bankCode", p.provider_bank_name AS "bankName",
        p.provider_payment_channel AS "paymentChannel", p.provider_account_masked AS "accountMasked",
        p.provider_paid_at AS "providerPaidAt", p.provider_response AS "providerMeta"
      FROM sasco.sales_payment_attempts p
      JOIN sasco.sales_orders o ON o.id = p.order_id
      JOIN sasco.warehouses w ON w.id = o.warehouse_id
      JOIN sasco.users u ON u.id = p.created_by
      WHERE ${clause}
      ORDER BY ${orderSql}
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `;
    const rows = (await this.db.pool.query(sql, [...values, query.pageSize, offsetOf(query.page, query.pageSize)])).rows;
    const items = rows.map(({ providerMeta, ...payment }) => ({
      ...payment, cardRead: readCardMetadata(providerMeta),
    }));
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
}
