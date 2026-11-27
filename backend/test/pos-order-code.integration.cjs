const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname, "../.env"));
const { Client } = require("pg");
const { PosService } = require("../.test-build/features/pos/pos.service");
const { Permission, PosOrderStatus, WarehouseType } = require("../.test-build/admin/keys");

test("POS order codes include warehouse codes and remain unique across stores (rollback)", async () => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    const suffix = randomBytes(6).toString("hex").toUpperCase();
    const userId = randomUUID();
    const warehouseIds = [randomUUID(), randomUUID(), randomUUID()];
    const codes = [`A_${suffix}`, `AX${suffix}`, `LONG_${suffix}`.padEnd(30, "X")];
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,'POS code test',$2,'x')", [userId, `${suffix}@test.invalid`]);
    for (let i = 0; i < warehouseIds.length; i++) {
      await client.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,$2,$3)", [warehouseIds[i], codes[i], WarehouseType.Store]);
    }
    const actor = { id: userId, warehouseIds, permissions: [Permission.PosSell] };
    const service = new PosService({ transaction: run => run(client) }, {});
    // Read back only the new order, without running payment-expiration maintenance.
    service.getOrder = async (_actor, id) => (await client.query("SELECT * FROM sasco.sales_orders WHERE id=$1", [id])).rows[0];
    const first = await service.createOrder(actor, { warehouseId: warehouseIds[0] });
    const date = first.code.slice(`SO-${codes[0]}-`.length, -5);
    assert.match(date, /^\d{8}$/);
    assert.equal(first.code, `SO-${codes[0]}-${date}-0001`);
    const secondStore = await service.createOrder(actor, { warehouseId: warehouseIds[1] });
    assert.equal(secondStore.code, `SO-${codes[1]}-${date}-0001`);
    const second = await service.createOrder(actor, { warehouseId: warehouseIds[0] });
    assert.equal(second.code, `SO-${codes[0]}-${date}-0002`);
    const longCode = await service.createOrder(actor, { warehouseId: warehouseIds[2] });
    assert.equal(longCode.code, `SO-${codes[2]}-${date}-0001`);
    assert.ok(longCode.code.length > 30);

    const insertCode = async (warehouseId, code) => client.query(
      `INSERT INTO sasco.sales_orders(id,code,warehouse_id,cashier_id,status,created_by,updated_by)
       VALUES ($1,$2,$3,$4,$5,$4,$4)`,
      [randomUUID(), code, warehouseId, userId, PosOrderStatus.Draft]
    );
    // '_' must be treated literally, and sequences must keep increasing past 9999.
    await insertCode(warehouseIds[1], `SO-${codes[1]}-${date}-99999`);
    await insertCode(warehouseIds[0], `SO-${codes[0]}-${date}-9999`);
    const tenThousand = await service.createOrder(actor, { warehouseId: warehouseIds[0] });
    assert.equal(tenThousand.code, `SO-${codes[0]}-${date}-10000`);
    const next = await service.createOrder(actor, { warehouseId: warehouseIds[0] });
    assert.equal(next.code, `SO-${codes[0]}-${date}-10001`);
    assert.equal(await service.nextCode(client, warehouseIds[0], new Date("2040-01-01T12:00:00Z")), `SO-${codes[0]}-20400101-0001`);

    // Reassigning a warehouse code must not reuse another warehouse's old order code.
    await client.query("UPDATE sasco.warehouses SET code=$2 WHERE id=$1", [warehouseIds[0], `OLD_${suffix}`]);
    await client.query("UPDATE sasco.warehouses SET code=$2 WHERE id=$1", [warehouseIds[2], codes[0]]);
    const reassigned = await service.createOrder(actor, { warehouseId: warehouseIds[2] });
    assert.equal(reassigned.code, `SO-${codes[0]}-${date}-10002`);
    await assert.rejects(service.nextCode(client, randomUUID(), new Date()), /Không tìm thấy kho\/cửa hàng/);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
