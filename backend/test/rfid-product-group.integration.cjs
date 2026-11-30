require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
const { Client } = require("pg");
const { RfidService } = require("../.test-build/features/rfid/rfid.service");
const { RfidStatus } = require("../.test-build/features/rfid/entities/rfid-tag.entity");

test("RFID lookup exposes product group IDs and names, including ungrouped products (rollback)", async () => {
  process.loadEnvFile(resolve(__dirname, "../.env"));
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    const actorId = randomUUID(), typeId = randomUUID(), groupIds = [randomUUID(), randomUUID()];
    const suffix = randomBytes(5).toString("hex");
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES($1,'RFID group test',$2,'x')", [actorId, `${suffix}@test.invalid`]);
    await client.query("INSERT INTO sasco.product_types(id,code,name,created_by,updated_by) VALUES($1,$2,'Test',$3,$3)", [typeId, `T-${suffix}`, actorId]);
    for (const [index, id] of groupIds.entries()) {
      await client.query("INSERT INTO sasco.product_groups(id,product_type_id,code,name,created_by,updated_by) VALUES($1,$2,$3,'Mỹ phẩm',$4,$4)", [id, typeId, `G${index}-${suffix}`, actorId]);
    }
    const epcs = [];
    for (let i = 0; i < 3; i++) {
      const productId = randomUUID(), skuId = randomUUID(), epc = randomBytes(12).toString("hex").toUpperCase();
      await client.query("INSERT INTO sasco.products(id,code,name,unit,product_group_id,created_by,updated_by) VALUES($1,$2,'Product','Hộp',$3,$4,$4)", [productId, `P${i}-${suffix}`, groupIds[i] ?? null, actorId]);
      await client.query("INSERT INTO sasco.skus(id,product_id,code,name,created_by,updated_by) VALUES($1,$2,$3,'SKU',$4,$4)", [skuId, productId, `S${i}-${suffix}`, actorId]);
      await client.query("INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5)", [randomUUID(), epc, skuId, RfidStatus.Created, actorId]);
      epcs.push(epc);
    }
    const service = new RfidService({ pool: client }, null, null);
    const result = await service.lookup({ id: actorId, warehouseIds: [], permissions: [] }, epcs);
    assert.deepEqual(result.notFound, []);
    assert.deepEqual(result.items.map((item) => item.productGroupId), [...groupIds, null]);
    assert.deepEqual(result.items.map((item) => item.productGroupName), ["Mỹ phẩm", "Mỹ phẩm", null]);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
