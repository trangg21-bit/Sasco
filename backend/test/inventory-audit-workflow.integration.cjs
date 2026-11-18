const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname, "../.env"));
const { Client } = require("pg");
const { InventoryAuditService } = require("../.test-build/features/inventory-audits/inventory-audit.service");
const { InventorySourceService } = require("../.test-build/features/inventory-audits/inventory-source.service");
const { Permission, WarehouseType } = require("../.test-build/admin/keys");
const { RfidStatus } = require("../.test-build/features/rfid/entities/rfid-tag.entity");
const Keys = require("../.test-build/features/inventory-audits/inventory-audit.keys");
const { sourceEvent: sourceSchema } = require("../.test-build/features/inventory-audits/dto/inventory-audit.dto");
const { InventoryAuditHandoverBasis: Basis, InventoryAuditConfirmation: Role, InventoryAuditReason: Reason,
  InventoryAuditMovementBucket: Bucket, InventoryAuditDecision: Decision, InventoryAuditReadClassification: Read,
  InventoryAuditDiscrepancyKind: Kind, InventoryAuditStatus: Status, InventoryAuditAdjustmentStatus: Adjustment } = Keys;
const Source = { System: "test-pos", Receipt: "receipt-test", Sale: "sale-test", Blocked: "blocked-test" };

test("live inventory audit workflow across shifts and EPC source synchronization (rollback)", async t => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(73102747)");
  try {
    if (!(await client.query("SELECT to_regclass('sasco.inventory_source_events') AS name")).rows[0].name)
      await client.query(readFileSync(resolve(__dirname, "../database/migrations/011-inventory-audit-workflow.sql"), "utf8"));
    if (!(await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema='sasco' AND table_name='inventory_source_events' AND column_name='payload_hash'")).rowCount)
      await client.query(readFileSync(resolve(__dirname, "../database/migrations/012-inventory-audit-source-integrity.sql"), "utf8"));
    const suffix = randomUUID().slice(0, 8), warehouse = randomUUID(), shift = randomUUID(), sku = randomUUID();
    const giverId = randomUUID(), receiverId = randomUUID();
    for (const [id, name] of [[giverId, "Giver"], [receiverId, "Receiver"]]) {
      await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,$2,$3,'unused')", [id, name, `${id}@workflow.test.invalid`]);
    }
    await client.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,'Workflow warehouse',$3)", [warehouse, `WF_${suffix}`, WarehouseType.Store]);
    await client.query("INSERT INTO sasco.shifts(id,code,name,start_time,end_time) VALUES ($1,$2,'Shift','08:00','16:00')", [shift, `WF_${suffix}`]);
    for (const id of [giverId, receiverId]) await client.query("INSERT INTO sasco.user_warehouses(user_id,warehouse_id) VALUES ($1,$2)", [id, warehouse]);
    if ((await client.query("SELECT to_regclass('sasco.skus') AS name")).rows[0].name) {
      const product = randomUUID();
      await client.query("INSERT INTO sasco.products(id,code,name,unit,created_by,updated_by) VALUES ($1,$2,'Workflow product','piece',$3,$3)", [product, `WFP_${suffix}`, giverId]);
      await client.query("INSERT INTO sasco.skus(id,product_id,code,name,created_by,updated_by) VALUES ($1,$2,$3,'Workflow SKU',$4,$4)", [sku, product, `WFS_${suffix}`, giverId]);
    }
    const tagIds = Array.from({ length: 6 }, () => randomUUID());
    const epcs = tagIds.map(id => id.replaceAll("-", "").slice(0, 24).toUpperCase());
    for (let i = 0; i < tagIds.length; i++) await client.query("INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$5)",
      [tagIds[i], epcs[i], sku, i === 3 ? RfidStatus.Sold : RfidStatus.Created, giverId]);
    const actor = { id: giverId, warehouseIds: [warehouse], permissions: Object.values(Permission) };
    const receiver = { ...actor, id: receiverId };
    const viewer = { ...actor, permissions: [Permission.AuditsRead] };
    let savepoint = 0;
    const db = {
      pool: {
        query: (...args) => client.query(...args),
        connect: async () => ({
          query: (sql, args) => {
            if (sql.startsWith("BEGIN")) return client.query("SAVEPOINT detail_read");
            if (sql === "COMMIT") return client.query("RELEASE SAVEPOINT detail_read");
            if (sql === "ROLLBACK") return client.query("ROLLBACK TO SAVEPOINT detail_read");
            return client.query(sql, args);
          }, release() {},
        }),
      },
      async transaction(run) {
        const name = `workflow_${++savepoint}`;
        await client.query(`SAVEPOINT ${name}`);
        try { const out = await run(client); await client.query(`RELEASE SAVEPOINT ${name}`); return out; }
        catch (error) { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); await client.query(`RELEASE SAVEPOINT ${name}`); throw error; }
      },
    };
    const audits = new InventoryAuditService(db), sources = new InventorySourceService(db);
    const input = { warehouseId: warehouse, areaId: null, shiftId: shift, receiverId, note: "Workflow test" };
    const source = (bucket, sourceId, ids, areaId = null) => ({ warehouseId: warehouse, areaId, sourceSystem: Source.System,
      sourceId, bucket, documentCode: sourceId, effectiveAt: new Date().toISOString(), counterCode: null, epcs: ids });
    const create = async () => (await audits.create(actor, input)).id;
    const finish = async (id, basis) => {
      await audits.count(actor, id);
      await audits.confirm(actor, id, Role.Giver);
      await assert.rejects(audits.confirm(actor, id, Role.Receiver), error => error.getStatus() === 403);
      await audits.confirm(receiver, id, Role.Receiver);
      await audits.close(actor, id, basis);
    };
    const receipt = source(Bucket.Receipt, Source.Receipt, epcs.slice(0, 3));
    await t.test("source synchronization is idempotent and permission checked", async () => {
      await assert.rejects(sources.record(viewer, receipt), error => error.getStatus() === 403);
      assert.equal((await sources.record(actor, receipt)).duplicate, false);
      assert.equal((await sources.record(actor, { ...receipt, epcs: [...receipt.epcs].reverse() })).duplicate, true);
      await assert.rejects(sources.record(actor, { ...receipt, epcs: receipt.epcs.slice(0, 1) }), error => error.getStatus() === 409);
      assert.equal(sourceSchema.safeParse({ ...receipt, paymentStatus: "failed" }).success, false);
    });
    const first = await create();
    await t.test("first audit snapshots current stock and prevents transactions during counting", async () => {
      const d = await audits.detail(actor, first);
      assert.equal(d.lines[0].openingQuantity, 3);
      assert.equal(d.lines[0].expectedQuantity, 3);
      await assert.rejects(audits.startScan(viewer, first, "TEST"), error => error.getStatus() === 403);
      await assert.rejects(sources.record(actor, source(Bucket.Sale, Source.Blocked, [epcs[0]])), error => error.getStatus() === 409);
      await assert.rejects(audits.detail({ ...actor, warehouseIds: [] }, first), error => error.getStatus() === 404);
      const { runId } = await audits.startScan(actor, first, "TEST");
      await audits.read(actor, first, runId, [epcs[0], epcs[0], epcs[1], epcs[2], epcs[3]]);
      await audits.complete(actor, first, runId, 3);
      const result = await audits.detail(actor, first);
      assert.equal(result.lines[0].actualQuantity, 3);
      assert.equal(result.reads.find(r => r.epc === epcs[0]).readCount, 2);
      assert.equal(result.reads.find(r => r.epc === epcs[3]).classification, Read.Sold);
      assert.equal(result.differences.length, 0);
      await finish(first, Basis.System);
      await assert.rejects(audits.startScan(actor, first, "TEST"), error => error.getStatus() === 409);
    });
    const sale = source(Bucket.Sale, Source.Sale, epcs.slice(0, 2));
    await sources.record(actor, sale);
    await sources.record(actor, sale);
    const second = await create();
    await t.test("next shift includes successful sale details and preserves recount history", async () => {
      const d = await audits.detail(actor, second);
      assert.equal(d.lines[0].openingQuantity, 3);
      assert.equal(d.lines[0].soldQuantity, 2);
      assert.equal(d.lines[0].expectedQuantity, 1);
      assert.equal(d.movementTags.length, 2);
      const run1 = await audits.startScan(actor, second, "TEST");
      await audits.complete(actor, second, run1.runId, 0);
      const run2 = await audits.startScan(actor, second, "TEST");
      await audits.read(actor, second, run2.runId, [epcs[2], epcs[2], "UNREGISTERED"]);
      await audits.complete(actor, second, run2.runId, 1);
      const result = await audits.detail(actor, second);
      assert.equal(result.runs.length, 2);
      assert.equal(result.audit.selectedRunId, run2.runId);
      assert.equal(result.lines[0].actualQuantity, 1);
      const unknown = result.differences.find(d => d.runId === run2.runId && d.kind === Kind.Unknown);
      await assert.rejects(audits.count(actor, second), error => error.getStatus() === 409);
      await audits.resolve(actor, second, { discrepancyId: unknown.id, reasonCode: Reason.UnknownTag, reasonNote: "Outside tag" });
      await finish(second, Basis.System);
    });
    const third = await create();
    await t.test("missing EPC requires reviewed adjustment and next shift must not apply it twice", async () => {
      const { runId } = await audits.startScan(actor, third, "TEST");
      await audits.complete(actor, third, runId, 0);
      const d = await audits.detail(actor, third);
      const missing = d.differences[0];
      assert.equal(missing.kind, Kind.Missing);
      await audits.resolve(actor, third, { discrepancyId: missing.id, reasonCode: Reason.UnpaidExit, reasonNote: "Gate alert checked" });
      await audits.evidence(actor, third, { discrepancyId: missing.id, sourceSystem: Source.System, sourceType: Keys.InventoryAuditEvidenceType.GateAlert,
        sourceId: "GATE_TEST", occurredAt: new Date().toISOString(), note: "Confirmed unpaid exit" });
      const adjustment = await audits.requestAdjustment(actor, third, { discrepancyId: missing.id, reason: "Confirmed missing" });
      await assert.rejects(audits.reviewAdjustment(viewer, third, adjustment.id, Decision.Approve), error => error.getStatus() === 403);
      await assert.rejects(audits.count(actor, third), error => error.getStatus() === 409);
      await audits.reviewAdjustment(actor, third, adjustment.id, Decision.Approve);
      assert.equal((await audits.detail(actor, third)).adjustments[0].status, Adjustment.Applied);
      await assert.rejects(audits.reviewAdjustment(actor, third, adjustment.id, Decision.Approve), error => error.getStatus() === 409);
      await assert.rejects(audits.cancel(actor, third, "Cannot reverse applied stock"), error => error.getStatus() === 409);
      await finish(third, Basis.AdjustedActual);
      const fourth = await create();
      assert.equal((await audits.detail(actor, fourth)).lines.length, 0);
      const run = await audits.startScan(actor, fourth, "TEST");
      await audits.complete(actor, fourth, run.runId, 0);
      await finish(fourth, Basis.System);
      assert.equal((await client.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2", [warehouse, sku])).rows[0].quantity, 0);
    });
    await t.test("unexpected EPC adjusts only an unposted stock gain, without counting the tag twice", async () => {
      const audit = await create();
      const tag = randomUUID(), epc = tag.replaceAll("-", "").slice(0, 24).toUpperCase();
      // Reproduce the existing manual RFID status API adding a tag without a stock-ledger posting.
      await client.query("INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,warehouse_id,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$6)",
        [tag, epc, sku, RfidStatus.InStock, warehouse, giverId]);
      const { runId } = await audits.startScan(actor, audit, "TEST");
      await audits.read(actor, audit, runId, [epc, epc]);
      await audits.complete(actor, audit, runId, 1);
      const d = (await audits.detail(actor, audit)).differences[0];
      assert.equal(d.kind, Kind.Unexpected);
      await audits.resolve(actor, audit, { discrepancyId: d.id, reasonCode: Reason.LateTransaction, reasonNote: "Manual RFID location without stock posting" });
      const request = await audits.requestAdjustment(actor, audit, { discrepancyId: d.id, reason: "Confirmed unposted stock gain" });
      await audits.reviewAdjustment(actor, audit, request.id, Decision.Approve);
      await finish(audit, Basis.AdjustedActual);
      assert.equal((await client.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2", [warehouse, sku])).rows[0].quantity, 1);
    });
    await t.test("area scope excludes other areas and identifies wrong-location reads", async () => {
      const areaA = await audits.createArea(actor, { warehouseId: warehouse, code: "A", name: "Area A" });
      const areaB = await audits.createArea(actor, { warehouseId: warehouse, code: "B", name: "Area B" });
      await sources.record(actor, source(Bucket.Receipt, "receipt-area-a", [epcs[4]], areaA.id));
      await sources.record(actor, source(Bucket.Receipt, "receipt-area-b", [epcs[5]], areaB.id));
      const balanceBefore = (await client.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2", [warehouse,sku])).rows[0].quantity;
      await assert.rejects(audits.assignLocations(viewer, { warehouseId: warehouse, areaId: areaA.id, epcs: [epcs[5]] }), error => error.getStatus() === 403);
      await assert.rejects(audits.assignLocations(actor, { warehouseId: warehouse, areaId: areaA.id, epcs: [epcs[5],epcs[3]] }), /Mọi EPC phải đang tồn/);
      assert.equal((await client.query("SELECT area_id FROM sasco.inventory_tag_locations WHERE tag_id=$1", [tagIds[5]])).rows[0].area_id,areaB.id,"one invalid EPC must not move the valid EPC in the same batch");
      await assert.rejects(audits.assignLocations(actor, { warehouseId: warehouse, areaId: randomUUID(), epcs: [epcs[5]] }), /Khu vực không thuộc/);
      assert.equal((await audits.assignLocations(actor, { warehouseId: warehouse, areaId: areaA.id, epcs: [epcs[5],epcs[5]] })).assigned,1);
      assert.equal((await client.query("SELECT area_id FROM sasco.inventory_tag_locations WHERE tag_id=$1", [tagIds[5]])).rows[0].area_id,areaA.id);
      await audits.assignLocations(actor, { warehouseId: warehouse, areaId: areaB.id, epcs: [epcs[5]] });
      assert.equal((await client.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2", [warehouse,sku])).rows[0].quantity,balanceBefore,"shelving must not add or remove stock");
      await audits.assignLocations(actor, { warehouseId: warehouse, areaId: areaA.id, epcs: [epcs[4]] });
      const areaAudit = (await audits.create(actor, { ...input, areaId: areaA.id })).id;
      assert.equal((await audits.detail(actor, areaAudit)).lines[0].expectedQuantity, 1);
      await assert.rejects(audits.assignLocations(actor, { warehouseId: warehouse, areaId: areaA.id, epcs: [epcs[5]] }), error => error.getStatus() === 409);
      const run = await audits.startScan(actor, areaAudit, "TEST");
      await audits.read(actor, areaAudit, run.runId, [epcs[4], epcs[5]]);
      await audits.complete(actor, areaAudit, run.runId, 1);
      const d = await audits.detail(actor, areaAudit);
      assert.equal(d.lines[0].actualQuantity, 1);
      assert.equal(d.differences[0].kind, Kind.WrongLocation);
      await audits.resolve(actor, areaAudit, { discrepancyId: d.differences[0].id, reasonCode: Reason.WrongLocation, reasonNote: "Adjacent shelf read" });
      await finish(areaAudit, Basis.System);
      const list = await audits.list(actor, { page: 1, pageSize: 2, warehouseId: warehouse });
      assert.equal(list.items.length, 2);
      assert.equal(list.total, 6);
      const empty = await audits.list({ ...actor, warehouseIds: [] }, { page: 1, pageSize: 20 });
      assert.equal(empty.total, 0);
    });
  } finally { await client.query("ROLLBACK"); await client.end(); }
});
