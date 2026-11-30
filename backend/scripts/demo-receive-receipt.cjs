// Chạy sau khi biên dịch backend vào .test-build. Không khởi động server.
// node scripts/demo-receive-receipt.cjs PN-2611-0005 --apply
require("reflect-metadata");
const { resolve } = require("node:path");
const { randomBytes } = require("node:crypto");
const { Client } = require("pg");
const { ReceiptsService } = require("../.test-build/features/receipts/receipts.service");
const { ReceiptStatus } = require("../.test-build/features/receipts/entities/receipt.entity");
const { InventoryService } = require("../.test-build/features/inventory/inventory.service");
const { RfidService } = require("../.test-build/features/rfid/rfid.service");
const { LabelTemplatesService } = require("../.test-build/features/label-templates/label-templates.service");
const { SkusService } = require("../.test-build/features/skus/skus.service");

const Argument = { Apply: "--apply" };
const DEMO_SKU_PREFIX = "DEMO-";
const MAX_DEMO_UNITS = 500;

async function main() {
  const code = process.argv[2];
  if (!code || code.startsWith("--")) throw new Error("Cần truyền mã phiếu nhập demo.");
  process.loadEnvFile(resolve(__dirname, "../.env"));
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  let committed = false;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(73102747)");
    const found = (await client.query(`SELECT r.id, r.status, r.warehouse_id, r.created_by, w.name AS warehouse
      FROM sasco.receipts r JOIN sasco.warehouses w ON w.id=r.warehouse_id
      WHERE r.code=$1 AND r.deleted_at IS NULL FOR UPDATE OF r`, [code])).rows;
    if (found.length !== 1) throw new Error("Không tìm thấy duy nhất một phiếu nhập theo mã.");
    const receipt = found[0];
    const db = { pool: client, transaction: (run) => run(client) };
    const skus = new SkusService(db, null);
    const labels = new LabelTemplatesService(db);
    const rfid = new RfidService(db, labels, skus);
    const service = new ReceiptsService(db, new InventoryService(db, skus), rfid, skus);
    const actor = { id: receipt.created_by, warehouseIds: [receipt.warehouse_id], permissions: [] };
    const detail = await service.get(actor, receipt.id, client);
    if (!detail.lines.length || detail.lines.some((l) => !l.skuCode.startsWith(DEMO_SKU_PREFIX))) {
      throw new Error("Chỉ giả lập phiếu có toàn bộ SKU mang tiền tố DEMO-.");
    }
    if (detail.totalQuantity > MAX_DEMO_UNITS) throw new Error("Phiếu demo quá lớn.");
    const reads = await service.reads(actor, receipt.id, client);
    console.log(JSON.stringify({ code, warehouse: receipt.warehouse, status: detail.status, expected: detail.totalQuantity,
      scanned: reads.length, lines: detail.lines.map((l) => ({ sku: l.skuCode, quantity: l.quantity })) }, null, 2));
    if (!process.argv.includes(Argument.Apply) || detail.status === ReceiptStatus.Completed) return;
    if (detail.status !== ReceiptStatus.Draft) throw new Error("Chỉ giả lập nhận hàng cho phiếu nháp.");
    for (const line of detail.lines) {
      const existing = reads.filter((r) => r.lineId === line.id).length;
      if (existing > line.quantity) throw new Error("Phiếu đã nhận thừa EPC; cần kiểm tra thủ công.");
      const missing = line.quantity - existing;
      if (!missing) continue;
      const generated = await rfid.generate(actor, { skuId: line.skuId, warehouseId: receipt.warehouse_id,
        epcs: Array.from({ length: missing }, () => randomBytes(12).toString("hex").toUpperCase()) });
      for (const item of generated.items) await service.receive(actor, receipt.id, item.epc);
    }
    const completed = await service.complete(actor, receipt.id);
    const received = await service.reads(actor, receipt.id, client);
    if (completed.status !== ReceiptStatus.Completed || received.length !== detail.totalQuantity) {
      throw new Error("Kết quả nhận hàng không khớp số lượng dự kiến.");
    }
    const tags = (await client.query(`SELECT t.status, count(*)::int AS quantity
      FROM sasco.receipt_tag_reads r JOIN sasco.rfid_tags t ON t.id=r.tag_id
      WHERE r.receipt_id=$1 GROUP BY t.status`, [receipt.id])).rows;
    await client.query("COMMIT");
    committed = true;
    console.log(JSON.stringify({ completed: completed.code, quantity: received.length, tags, epcs: received.map((r) => r.epc) }, null, 2));
  } finally {
    if (!committed) await client.query("ROLLBACK");
    await client.end();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
