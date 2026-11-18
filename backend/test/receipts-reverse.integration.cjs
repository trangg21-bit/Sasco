const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname, "../.env"));
const { Client } = require("pg");
const { ConflictException } = require("@nestjs/common");
const { ReceiptsService } = require("../.test-build/features/receipts/receipts.service");
const { InventoryService } = require("../.test-build/features/inventory/inventory.service");
const { RfidService } = require("../.test-build/features/rfid/rfid.service");
const { LabelTemplatesService } = require("../.test-build/features/label-templates/label-templates.service");

test("reversing a completed receipt restores stock, voids RFID, and refuses when goods left the warehouse (rollback)", async () => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  await client.query("BEGIN");
  let savepoint = 0;
  // Mỗi `transaction` của service là một savepoint trong giao dịch ngoài; cuối test rollback hết.
  const db = {
    pool: client,
    async transaction(run) {
      const name = `reverse_${++savepoint}`;
      await client.query(`SAVEPOINT ${name}`);
      try { const out = await run(client); await client.query(`RELEASE SAVEPOINT ${name}`); return out; }
      catch (error) { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); await client.query(`RELEASE SAVEPOINT ${name}`); throw error; }
    },
  };
  try {
    const suffix = randomBytes(5).toString("hex");
    const userId = randomUUID(), warehouse = randomUUID(), productId = randomUUID(), sku = randomUUID();
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,'Reverse test',$2,'x')", [userId, `${suffix}@test.invalid`]);
    await client.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,$3,'warehouse')", [warehouse, `R_${suffix}`, `Kho ${suffix}`]);
    await client.query("INSERT INTO sasco.products(id,code,name,unit,created_by,updated_by) VALUES ($1,$2,'SP kiểm thử','Hộp',$3,$3)", [productId, `P_${suffix}`, userId]);
    await client.query("INSERT INTO sasco.skus(id,product_id,code,name,created_by,updated_by) VALUES ($1,$2,$3,'SKU R',$4,$4)", [sku, productId, `S_${suffix}`, userId]);
    const actor = { id: userId, warehouseIds: [warehouse], permissions: [] };

    const skusStub = {}; // chỉ dùng khi tạo / sửa phiếu, không dùng ở hoàn tất / đảo
    const inventory = new InventoryService(db, skusStub);
    const rfid = new RfidService(db, new LabelTemplatesService(db), skusStub);
    const service = new ReceiptsService(db, inventory, rfid, skusStub);

    let n = 0;
    const completedReceipt = async quantity => {
      const id = randomUUID();
      await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,total_quantity,created_by,updated_by) VALUES ($1,$2,$3,'NCC',current_date,$4,$5,$5)",
        [id, `PN-R${++n}-${suffix}`, warehouse, quantity, userId]);
      await client.query("INSERT INTO sasco.receipt_lines(id,receipt_id,line_no,sku_id,quantity,created_by,updated_by) VALUES ($1,$2,1,$3,$4,$5,$5)", [randomUUID(), id, sku, quantity, userId]);
      for (let index=0; index<quantity; index++) {
        const epc=randomBytes(12).toString("hex").toUpperCase();
        await client.query("INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,created_by,updated_by) VALUES($1,$2,$3,'created',$4,$4)",[randomUUID(),epc,sku,userId]);
        await service.receive(actor,id,epc);
      }
      return (await service.complete(actor, id)).id;
    };
    const balance = async () => Number((await client.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2", [warehouse, sku])).rows[0]?.quantity ?? 0);
    const tags = async receiptId => (await client.query(
      "SELECT t.* FROM sasco.rfid_tags t JOIN sasco.receipt_lines l ON l.id=t.receipt_line_id WHERE l.receipt_id=$1", [receiptId])).rows;

    // 1) Đảo thành công: tồn về 0, RFID void, có biến động adjust âm gắn đủ EPC, phiếu Đã hủy kèm người + lý do
    const first = await completedReceipt(3);
    assert.equal(await balance(), 3);
    const reversed = await service.reverse(actor, first, "Nhập nhầm số lượng");
    assert.equal(reversed.status, "cancelled");
    assert.equal(reversed.cancelReason, "Nhập nhầm số lượng");
    assert.equal(reversed.cancelledBy, userId);
    assert.equal(reversed.cancelledByName, "Reverse test");
    assert.ok(reversed.completedAt, "giữ lại thông tin lần nhập kho");
    assert.equal(await balance(), 0);
    const voided = await tags(first);
    assert.equal(voided.length, 3);
    assert.ok(voided.every(t => t.status === "void" && t.warehouse_id === null && t.void_reason.includes("PN-R1")));
    const movement = (await client.query("SELECT * FROM sasco.inventory_movements WHERE ref_type='receipt' AND ref_id=$1 AND quantity_change<0", [first])).rows;
    assert.equal(movement.length, 1);
    assert.equal(movement[0].type, "adjust");
    assert.equal(movement[0].quantity_change, -3);
    assert.equal(movement[0].quantity_after, 0);
    assert.equal(Number((await client.query("SELECT count(*) FROM sasco.inventory_movement_tag_links WHERE movement_id=$1", [movement[0].id])).rows[0].count), 3);
    await assert.rejects(service.reverse(actor, first, "Lần hai"), ConflictException, "phiếu đã hủy không đảo lại được");
    assert.equal(await balance(), 0);

    // 2) Hàng đã rời kho (một RFID đã bán): từ chối và không đổi gì
    const sold = await completedReceipt(2);
    await client.query("UPDATE sasco.rfid_tags SET status='sold', warehouse_id=NULL WHERE id=(SELECT t.id FROM sasco.rfid_tags t JOIN sasco.receipt_lines l ON l.id=t.receipt_line_id WHERE l.receipt_id=$1 LIMIT 1)", [sold]);
    await client.query("UPDATE sasco.inventory_balances SET quantity=1 WHERE warehouse_id=$1 AND sku_id=$2", [warehouse, sku]);
    await assert.rejects(service.reverse(actor, sold, "Thử"), /đã bán, thất lạc/);
    assert.equal(await balance(), 1);
    assert.equal((await client.query("SELECT status FROM sasco.receipts WHERE id=$1", [sold])).rows[0].status, "completed");
    assert.equal((await tags(sold)).filter(t => t.status === "in_stock").length, 1);
    await client.query("UPDATE sasco.inventory_balances SET quantity=0 WHERE warehouse_id=$1 AND sku_id=$2", [warehouse, sku]);

    // 3) Tồn hiện tại không đủ để trừ lại: từ chối, RFID giữ nguyên
    const short = await completedReceipt(2);
    await client.query("UPDATE sasco.inventory_balances SET quantity=1 WHERE warehouse_id=$1 AND sku_id=$2", [warehouse, sku]);
    await assert.rejects(service.reverse(actor, short, "Thử"), /Tồn kho không đủ/);
    assert.ok((await tags(short)).every(t => t.status === "in_stock"), "lỗi thì rollback, RFID chưa bị void");

    // 3b) Phiếu cũ hoàn tất khi chưa có RFID (0 thẻ): vẫn đảo được, chỉ trừ tồn
    const legacy = await completedReceipt(2);
    await client.query("DELETE FROM sasco.receipt_tag_reads WHERE receipt_id=$1", [legacy]);
    await client.query("DELETE FROM sasco.inventory_movement_tag_links WHERE tag_id IN (SELECT t.id FROM sasco.rfid_tags t JOIN sasco.receipt_lines l ON l.id=t.receipt_line_id WHERE l.receipt_id=$1)",[legacy]);
    await client.query("DELETE FROM sasco.rfid_tags WHERE receipt_line_id IN (SELECT id FROM sasco.receipt_lines WHERE receipt_id=$1)", [legacy]);
    const before = await balance();
    assert.equal((await service.reverse(actor, legacy, "Phiếu cũ nhập nhầm")).status, "cancelled");
    assert.equal(await balance(), before - 2);

    // 3c) Có RFID nhưng lệch số lượng (thiếu 1 thẻ): dữ liệu bất thường, từ chối và không đổi gì
    const partial = await completedReceipt(2);
    await client.query("DELETE FROM sasco.receipt_tag_reads WHERE receipt_id=$1", [partial]);
    await client.query("DELETE FROM sasco.inventory_movement_tag_links WHERE tag_id IN (SELECT t.id FROM sasco.rfid_tags t JOIN sasco.receipt_lines l ON l.id=t.receipt_line_id WHERE l.receipt_id=$1)",[partial]);
    await client.query("DELETE FROM sasco.rfid_tags WHERE id=(SELECT t.id FROM sasco.rfid_tags t JOIN sasco.receipt_lines l ON l.id=t.receipt_line_id WHERE l.receipt_id=$1 LIMIT 1)", [partial]);
    const beforePartial = await balance();
    await assert.rejects(service.reverse(actor, partial, "Thử"), /1 RFID nhưng nhập 2/);
    assert.equal(await balance(), beforePartial);
    assert.equal((await client.query("SELECT status FROM sasco.receipts WHERE id=$1", [partial])).rows[0].status, "completed");

    // 4) Phiếu Nháp không dùng đường này; người ngoài kho không thấy phiếu
    const draft = randomUUID();
    await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,created_by,updated_by) VALUES ($1,$2,$3,'NCC',current_date,$4,$4)", [draft, `PN-R9-${suffix}`, warehouse, userId]);
    await assert.rejects(service.reverse(actor, draft, "Thử"), ConflictException);
    await assert.rejects(service.reverse({ ...actor, warehouseIds: [] }, first, "Thử"), /Không tìm thấy phiếu nhập/);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
