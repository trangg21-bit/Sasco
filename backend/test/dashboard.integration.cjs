const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname, "../.env"));
const { Client } = require("pg");
const { DashboardService } = require("../.test-build/features/dashboard/dashboard.service");
const { overviewQuery } = require("../.test-build/features/dashboard/dto/dashboard.dto");
const { todayVn } = require("../.test-build/features/dashboard/dashboard.period");

test("dashboard aggregates stock, value, movements and completed receipts within assigned warehouses (rollback)", async () => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  await client.query("BEGIN");
  const service = new DashboardService({ pool: client });
  try {
    const suffix = randomBytes(5).toString("hex");
    const userId = randomUUID(), productId = randomUUID(), skuA = randomUUID(), skuB = randomUUID(), skuC = randomUUID(), skuD = randomUUID();
    const wh1 = randomUUID(), wh2 = randomUUID(), other = randomUUID();
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,$2,$3,'x')", [userId, "Dashboard test", `${suffix}@test.invalid`]);
    for (const [id, n] of [[wh1, 1], [wh2, 2], [other, 3]]) {
      await client.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,$3,'warehouse')", [id, `T${n}_${suffix}`, `Kho ${n} ${suffix}`]);
    }
    await client.query("INSERT INTO sasco.products(id,code,name,unit,created_by,updated_by) VALUES ($1,$2,'SP kiểm thử','Hộp',$3,$3)", [productId, `P_${suffix}`, userId]);
    await client.query("INSERT INTO sasco.skus(id,product_id,code,name,min_stock,created_by,updated_by) VALUES ($1,$2,$3,'SKU A',10,$4,$4), ($5,$2,$6,'SKU B',0,$4,$4)",
      [skuA, productId, `A_${suffix}`, userId, skuB, `B_${suffix}`]);
    // SKU ngừng hoạt động: C còn tồn 7 (vẫn tính tồn), D tồn 0 (không báo hết hàng)
    await client.query("INSERT INTO sasco.skus(id,product_id,code,name,active,created_by,updated_by) VALUES ($1,$2,$3,'SKU C',false,$4,$4), ($5,$2,$6,'SKU D',false,$4,$4)",
      [skuC, productId, `C_${suffix}`, userId, skuD, `D_${suffix}`]);
    // wh1: A tồn 5 (sắp hết), B tồn 0 (hết); wh2: A tồn 20; kho "other" không được gán
    for (const [wh, sku, qty] of [[wh1, skuA, 5], [wh1, skuB, 0], [wh2, skuA, 20], [wh2, skuC, 7], [wh1, skuD, 0], [other, skuA, 999]]) {
      await client.query("INSERT INTO sasco.inventory_balances(warehouse_id,sku_id,quantity,created_by,updated_by) VALUES ($1,$2,$3,$4,$4)", [wh, sku, qty, userId]);
    }
    // Giá vốn bình quân SKU A = (10×100 + 10×300) / 20 = 200
    for (const [n, cost] of [[1, 100], [2, 300]]) {
      const id = randomUUID();
      await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,status,total_quantity,completed_at,completed_by,created_by,updated_by) VALUES ($1,$2,$3,'NCC',current_date,'completed',10,now(),$4,$4,$4)",
        [id, `PN-D${n}-${suffix}`, wh1, userId]);
      await client.query("INSERT INTO sasco.receipt_lines(id,receipt_id,line_no,sku_id,quantity,unit_cost,created_by,updated_by) VALUES ($1,$2,1,$3,10,$4,$5,$5)", [randomUUID(), id, skuA, cost, userId]);
    }
    // Phiếu chưa hoàn tất / đã hủy và phiếu hoàn tất ở kho không được gán: đều không được tính
    await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,status,total_quantity,created_by,updated_by) VALUES ($1,$2,$3,'NCC chưa xong',current_date,'draft',7,$4,$4)",
      [randomUUID(), `PN-D3-${suffix}`, wh1, userId]);
    await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,status,total_quantity,cancelled_at,cancelled_by,cancel_reason,created_by,updated_by) VALUES ($1,$2,$3,'NCC hủy',current_date,'cancelled',9,now(),$4,'test',$4,$4)",
      [randomUUID(), `PN-D4-${suffix}`, wh1, userId]);
    await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,status,total_quantity,completed_at,completed_by,created_by,updated_by) VALUES ($1,$2,$3,'NCC kho lạ',current_date,'completed',50,now(),$4,$4,$4)",
      [randomUUID(), `PN-D5-${suffix}`, other, userId]);
    // Phiếu hoàn tất tạo 40 ngày trước: vẫn là phiếu gần nhất còn lại, xếp sau các phiếu mới tạo
    await client.query("INSERT INTO sasco.receipts(id,code,warehouse_id,supplier_name,receipt_date,status,total_quantity,total_amount,completed_at,completed_by,created_at,created_by,updated_by) VALUES ($1,$2,$3,'NCC cũ',current_date,'completed',4,400,now() - interval '40 days',$4,now() - interval '40 days',$4,$4)",
      [randomUUID(), `PN-D6-${suffix}`, wh1, userId]);
    // Hôm nay: nhập 10 và xuất 3 tại wh1; kho không được gán cũng có phát sinh nhưng không được tính
    for (const [wh, change] of [[wh1, 10], [wh1, -3], [other, 500]]) {
      await client.query("INSERT INTO sasco.inventory_movements(id,warehouse_id,sku_id,type,quantity_change,quantity_after,ref_type,ref_id,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,100,'test',$6,$7,$7)",
        [randomUUID(), wh, skuA, change > 0 ? "receipt" : "issue", change, randomUUID(), userId]);
    }

    // 40 ngày trước: nhập thêm 4 (nằm ngoài 14 ngày, nằm trong một năm)
    await client.query("INSERT INTO sasco.inventory_movements(id,warehouse_id,sku_id,type,quantity_change,quantity_after,ref_type,ref_id,effective_at,created_by,updated_by) VALUES ($1,$2,$3,'receipt',4,100,'test',$4,now() - interval '40 days',$5,$5)",
      [randomUUID(), wh1, skuA, randomUUID(), userId]);

    // RFID: 2 tag trong kho wh1 + 1 tag trong kho không được gán; tag mới tạo / thất lạc không gắn kho
    const tag = (n, status, wh) => client.query("INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,warehouse_id,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$6)",
      [randomUUID(), `E${suffix}${n}`.toUpperCase(), skuA, status, wh, userId]);
    await tag(1, "in_stock", wh1); await tag(2, "in_stock", wh1); await tag(3, "in_stock", other);
    await tag(4, "created", null); await tag(5, "lost", null);

    const actor = { warehouseIds: [wh1, wh2] };
    const all = await service.overview(actor, { days: 14 });
    assert.equal(all.kpis.skuInStock, 2);
    assert.ok(all.kpis.skuTotal >= 4 && all.kpis.productTotal >= 1);
    assert.equal(all.kpis.stockValue, (5 + 20) * 200);
    assert.equal(all.kpis.lowCount, 1);
    assert.equal(all.kpis.outCount, 1);
    // Chỉ phiếu hoàn tất trong kho được gán (bỏ phiếu chưa xong, đã hủy, kho lạ), xếp theo thời gian tạo mới nhất trước
    assert.deepEqual(all.recentReceipts.map(r => r.party), ["NCC", "NCC", "NCC cũ"]);
    assert.ok(all.recentReceipts.every(r => r.warehouseName.startsWith("Kho 1") && typeof r.createdAt === "string"));
    assert.equal(all.recentReceipts[0].quantity, 10);
    assert.ok(all.recentReceipts.length <= 5);
    // Không phụ thuộc kỳ: kỳ hẹp quanh 40 ngày trước vẫn trả cùng danh sách
    assert.equal((await service.overview(actor, { days: 7 })).recentReceipts.length, 3);
    assert.equal(all.movements.length, 14);
    assert.equal(all.inboundTotal, 10);
    assert.equal(all.outboundTotal, 3);
    assert.deepEqual(all.movements.slice(0, 13).map(d => d.inbound + d.outbound), Array(13).fill(0));
    assert.equal((await service.overview(actor, { days: 7 })).movements.length, 7);
    assert.equal(all.granularity, "day");
    assert.equal(all.rfid.inStock, 2);
    assert.ok(all.rfid.created >= 1 && all.rfid.lost >= 1);
    assert.equal(all.dateTo, todayVn());

    // Khoảng ngày tùy chọn: 60 ngày gom theo ngày, thấy cả phát sinh 40 ngày trước
    const day = (offset) => new Date(Date.parse(`${todayVn()}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    const custom = await service.overview(actor, { dateFrom: day(-59), dateTo: day(0) });
    assert.equal(custom.granularity, "day");
    assert.equal(custom.movements.length, 60);
    assert.equal(custom.inboundTotal, 14);
    // Một năm: gom theo tháng, tổng không đổi
    const year = await service.overview(actor, { dateFrom: day(-364), dateTo: day(0) });
    assert.equal(year.granularity, "month");
    assert.equal(year.movements.length, 13);
    assert.ok(year.movements.every(m => m.date.endsWith("-01")));
    assert.equal(year.inboundTotal, 14);
    assert.equal(year.outboundTotal, 3);
    // Khoảng hẹp chỉ quanh ngày 40 trước: chỉ thấy 4
    const narrow = await service.overview(actor, { dateFrom: day(-41), dateTo: day(-39) });
    assert.equal(narrow.inboundTotal, 4);
    assert.equal(narrow.outboundTotal, 0);

    // Kiểm tra tham số
    assert.equal(overviewQuery.safeParse({ days: "14" }).success, true);
    assert.equal(overviewQuery.safeParse({ dateFrom: "2026-01-01", dateTo: "2026-02-01" }).success, true);
    for (const bad of [
      { dateFrom: "2026-01-01" },
      { dateTo: "2026-01-01" },
      { dateFrom: "2026-03-01", dateTo: "2026-02-01" },
      { dateFrom: "2025-01-01", dateTo: "2026-06-01" },
      { dateFrom: "2026-02-30", dateTo: "2026-03-01" },
      { days: "7", dateFrom: "2026-01-01", dateTo: "2026-01-05" },
      { days: "30" },
    ]) assert.equal(overviewQuery.safeParse(bad).success, false, JSON.stringify(bad));

    const group = all.valueByGroup.find(g => g.name === "Chưa phân nhóm");
    assert.equal(group.value, (5 + 20) * 200);
    const mine = all.attention.items.filter(i => [wh1, wh2].includes(i.warehouseId));
    assert.equal(mine.length, all.attention.total);
    assert.deepEqual(mine.map(i => [i.skuCode, i.status]).sort(), [[`A_${suffix}`, "low"], [`B_${suffix}`, "out"]].sort());

    const filtered = await service.overview(actor, { days: 14, warehouseId: wh2 });
    assert.equal(filtered.kpis.stockValue, 20 * 200);
    assert.equal(filtered.kpis.lowCount, 0);
    assert.equal(filtered.rfid.inStock, 0);
    assert.deepEqual(filtered.recentReceipts, []);
    assert.equal(filtered.inboundTotal, 0);

    // Kho không được gán thì không thấy gì
    const denied = await service.overview(actor, { days: 14, warehouseId: other });
    assert.equal(denied.kpis.stockValue, 0);
    assert.equal(denied.rfid.inStock, 0);

    const notices = await service.notifications({ warehouseIds: [wh1] });
    assert.ok(notices.some(n => n.id === `out:${wh1}:${skuB}`));
    assert.ok(notices.every(n => n.kind === "out_of_stock"));
    assert.ok(!notices.some(n => n.id.includes(other)));
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
