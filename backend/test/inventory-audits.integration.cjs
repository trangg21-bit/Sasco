const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { Client } = require("pg");
const {
  InventoryAuditStatus: Status, InventoryAuditOpeningSource: Opening,
  InventoryAuditHandoverBasis: Basis, InventoryAuditSnapshotKind: Snapshot,
  InventoryAuditScanStatus: Scan, InventoryAuditReadClassification: Read,
  InventoryAuditDiscrepancyKind: Kind, InventoryAuditDiscrepancyStatus: Resolution,
  InventoryAuditReason: Reason, InventoryAuditEventType: Event,
  InventoryAuditMovementBucket: Bucket,
  InventoryAuditAdjustmentStatus: Adjustment, InventoryAuditReferenceType: Reference,
} = require("../.test-build/features/inventory-audits/inventory-audit.keys");
const { RfidStatus } = require("../.test-build/features/rfid/entities/rfid-tag.entity");
const { WarehouseType, PostgresError } = require("../.test-build/admin/keys");
process.loadEnvFile(resolve(__dirname, "../.env"));
const ConstraintError = { Check: "23514", ForeignKey: PostgresError.ForeignKey, Unique: PostgresError.Unique };
const LedgerType = { Adjustment: "adjust" };

test("inventory audit schema: EPC counts, scope, approval and handover invariants (rollback)", async t => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  await client.query("BEGIN");
  // Also validates pending DDL before the real migration. No tables or fixtures survive rollback.
  try {
    const exists = (await client.query("SELECT to_regclass('sasco.inventory_audits') AS name")).rows[0].name;
    if (!exists) await client.query(readFileSync(resolve(__dirname, "../database/migrations/010-inventory-audits.sql"), "utf8"));
    const actor = randomUUID(), warehouse = randomUUID(), otherWarehouse = randomUUID(), shift = randomUUID();
    const sku = randomUUID(), audit = randomUUID(), run = randomUUID(), area = randomUUID();
    const suffix = randomUUID().slice(0, 8);
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,'Audit test',$2,'unused')", [actor, `${suffix}@audit.test.invalid`]);
    // Other members' migrations may already exist in the shared database.
    if ((await client.query("SELECT to_regclass('sasco.skus') AS name")).rows[0].name) {
      const product = randomUUID();
      await client.query("INSERT INTO sasco.products(id,code,name,unit,created_by,updated_by) VALUES ($1,$2,'Audit product','piece',$3,$3)", [product, `P_${suffix}`, actor]);
      await client.query("INSERT INTO sasco.skus(id,product_id,code,name,created_by,updated_by) VALUES ($1,$2,$3,'Audit SKU',$4,$4)", [sku, product, `SKU_${suffix}`, actor]);
    }
    await client.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,'Audit test',$3),($4,$5,'Other warehouse',$3)",
      [warehouse, `AUD_${suffix}`, WarehouseType.Store, otherWarehouse, `OTHER_${suffix}`]);
    await client.query("INSERT INTO sasco.shifts(id,code,name,start_time,end_time) VALUES ($1,$2,'Night shift','22:00','06:00')", [shift, `AUD_${suffix}`]);
    await client.query("INSERT INTO sasco.warehouse_areas(id,warehouse_id,code,name,created_by,updated_by) VALUES ($1,$2,'A','Shelf A',$3,$3)", [area, warehouse, actor]);
    async function expectConstraint(sql, values, code = ConstraintError.Check) {
      await client.query("SAVEPOINT expected_failure");
      try { await assert.rejects(client.query(sql, values), error => error.code === code); }
      finally { await client.query("ROLLBACK TO SAVEPOINT expected_failure"); await client.query("RELEASE SAVEPOINT expected_failure"); }
    }
    const insertAudit = `INSERT INTO sasco.inventory_audits
      (id,code,warehouse_id,area_id,shift_id,business_date,started_at,cutoff_at,opening_source,giver_id,created_by,updated_by)
      VALUES ($1,$2,$3,$4,$5,'2026-11-13',NULL,NULL,CASE WHEN $6::text IS NOT NULL THEN NULL END,$7,$7,$7)`;
    await client.query(insertAudit, [audit, `KK_${suffix}`, warehouse, null, shift, Opening.InitialSnapshot, actor]);
    await client.query(`UPDATE sasco.inventory_audits SET status=$2,started_at='2026-11-13T01:00Z',opened_at=now(),opening_source=$3 WHERE id=$1`, [audit,Status.Working,Opening.InitialSnapshot]);
    await client.query(`UPDATE sasco.inventory_audits SET status=$2,cutoff_at='2026-11-13T09:00Z',snapshot_at=now() WHERE id=$1`, [audit,Status.Draft]);
    await t.test("whole-warehouse session blocks overlapping area sessions and foreign areas", async () => {
      await client.query("SAVEPOINT overlapping_schedule");
      const scheduled = randomUUID();
      await client.query(insertAudit, [scheduled, `OVER_${suffix}`, warehouse, area, shift, Opening.InitialSnapshot, actor]);
      await expectConstraint(`UPDATE sasco.inventory_audits SET status=$2,started_at=now(),opened_at=now(),opening_source=$3 WHERE id=$1`, [scheduled,Status.Working,Opening.InitialSnapshot]);
      await client.query("ROLLBACK TO SAVEPOINT overlapping_schedule");
      await client.query("RELEASE SAVEPOINT overlapping_schedule");
      await expectConstraint(insertAudit, [randomUUID(), `FOREIGN_${suffix}`, otherWarehouse, area, shift, Opening.InitialSnapshot, actor], ConstraintError.ForeignKey);
      await expectConstraint("UPDATE sasco.inventory_audits SET status=$2 WHERE id=$1", [audit, Status.Closed]);
    });
    await client.query(`INSERT INTO sasco.inventory_audit_lines
      (id,audit_id,sku_id,sku_code,product_name,unit_name,opening_quantity,receipt_quantity,return_quantity,sold_quantity,issue_quantity,adjustment_quantity,created_by,updated_by)
      VALUES ($1,$2,$3,'SKU_TEST','Test goods','piece',10,2,1,4,1,-1,$4,$4)`, [randomUUID(), audit, sku, actor]);
    await t.test("expected quantity uses all movement components; uncounted is NULL", async () => {
      const line = (await client.query("SELECT expected_quantity,actual_quantity,difference_quantity FROM sasco.inventory_audit_lines WHERE audit_id=$1", [audit])).rows[0];
      assert.deepEqual(line, { expected_quantity: 7, actual_quantity: null, difference_quantity: null });
      await client.query("UPDATE sasco.inventory_audit_lines SET opening_quantity=2,receipt_quantity=0,return_quantity=0,sold_quantity=0,issue_quantity=0,adjustment_quantity=0 WHERE audit_id=$1", [audit]);
    });
    const tags = [randomUUID(), randomUUID(), randomUUID()];
    const epcs = tags.map(id => id.replaceAll("-", "").slice(0, 24).toUpperCase());
    for (let i = 0; i < tags.length; i++) {
      await client.query("INSERT INTO sasco.rfid_tags(id,epc,sku_id,status,warehouse_id,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$6)",
        [tags[i], epcs[i], sku, i === 2 ? RfidStatus.Sold : RfidStatus.InStock, i === 2 ? null : warehouse, actor]);
    }
    for (const kind of Object.values(Snapshot)) {
      for (let i = 0; i < 2; i++) await client.query(`INSERT INTO sasco.inventory_audit_tags
        (id,audit_id,sku_id,tag_id,epc,snapshot_kind,tag_status,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)`,
        [randomUUID(), audit, sku, tags[i], epcs[i], kind, RfidStatus.InStock, actor]);
    }
    await client.query("UPDATE sasco.inventory_audits SET status=$2 WHERE id=$1", [audit, Status.Counting]);
    await client.query(`INSERT INTO sasco.inventory_audit_scan_runs(id,audit_id,run_no,device_code,started_at,created_by,updated_by)
      VALUES ($1,$2,1,'M9200N',now(),$3,$3)`, [run, audit, actor]);
    const insertRead = `INSERT INTO sasco.inventory_audit_scan_reads
      (id,audit_id,run_id,epc,tag_id,sku_id,classification,tag_status,first_read_at,last_read_at,created_by,updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),now(),$9,$9)`;
    const validRead = [randomUUID(), audit, run, epcs[0], tags[0], sku, Read.Valid, RfidStatus.InStock, actor];
    await client.query(insertRead, validRead);
    await client.query(insertRead, [randomUUID(), audit, run, epcs[2], tags[2], sku, Read.Sold, RfidStatus.Sold, actor]);
    await client.query(insertRead, [randomUUID(), audit, run, 'UNKNOWN', null, null, Read.Unknown, null, actor]);
    await t.test("deduplicates EPC, preserves unknown/sold reads without counting them", async () => {
      await expectConstraint(insertRead, [randomUUID(), ...validRead.slice(1)], ConstraintError.Unique);
      await expectConstraint(insertRead, [randomUUID(), audit, run, 'BAD', tags[2], sku, Read.Valid, RfidStatus.Sold, actor]);
      const count = (await client.query("SELECT count(*)::int AS count FROM sasco.inventory_audit_scan_reads WHERE run_id=$1 AND classification=$2", [run, Read.Valid])).rows[0].count;
      assert.equal(count, 1);
      await expectConstraint("UPDATE sasco.inventory_audits SET status=$2,selected_run_id=$3,counted_at=now(),counted_by=$4 WHERE id=$1", [audit, Status.Counted, run, actor]);
    });
    const insertMovement = `INSERT INTO sasco.inventory_audit_movements
      (id,audit_id,sku_id,bucket,quantity_change,effective_at,source_system,source_type,source_id,source_line_id,document_code,created_by,updated_by)
      VALUES ($1,$2,$3,$4,$5,'2026-11-13T02:00Z','test_pos','sale','ORDER_1','LINE_1','ORDER_1',$6,$6)`;
    await t.test("source line cannot be ingested twice; sale cannot add stock", async () => {
      await client.query("SAVEPOINT source_fixture");
      await client.query(insertMovement, [randomUUID(), audit, sku, Bucket.Sale, -1, actor]);
      await expectConstraint(insertMovement, [randomUUID(), audit, sku, Bucket.Sale, -1, actor], ConstraintError.Unique);
      await expectConstraint(insertMovement, [randomUUID(), audit, sku, Bucket.Sale, 1, actor]);
      await client.query("ROLLBACK TO SAVEPOINT source_fixture");
      await client.query("RELEASE SAVEPOINT source_fixture");
    });
    await client.query("UPDATE sasco.inventory_audit_scan_runs SET status=$2,finished_at=now() WHERE id=$1", [run, Scan.Completed]);
    await client.query("UPDATE sasco.inventory_audits SET status=$2,selected_run_id=$3 WHERE id=$1", [audit, Status.Reconciling, run]);
    await client.query("UPDATE sasco.inventory_audit_lines SET actual_quantity=1,handover_quantity=2 WHERE audit_id=$1", [audit]);
    const discrepancy = randomUUID();
    await client.query(`INSERT INTO sasco.inventory_audit_discrepancies(id,audit_id,run_id,epc,tag_id,sku_id,kind,created_by,updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)`, [discrepancy, audit, run, epcs[1], tags[1], sku, Kind.Missing, actor]);
    await client.query(`INSERT INTO sasco.inventory_audit_discrepancies
      (id,audit_id,run_id,epc,kind,status,reason_code,resolved_at,resolved_by,created_by,updated_by)
      VALUES ($1,$2,$3,'UNKNOWN',$4,$5,$6,now(),$7,$7,$7)`,
      [randomUUID(), audit, run, Kind.Unknown, Resolution.Accepted, Reason.UnknownTag, actor]);
    await client.query("UPDATE sasco.inventory_audits SET status=$2,counted_at=now(),counted_by=$3 WHERE id=$1", [audit, Status.Counted, actor]);
    const close = `UPDATE sasco.inventory_audits SET status=$2,handover_basis=$3,receiver_id=$4,
      giver_confirmed_at=now(),receiver_confirmed_at=now(),closed_at=now(),closed_by=$4 WHERE id=$1`;
    await t.test("blocks unresolved discrepancies and unapproved actual handover", async () => {
      await expectConstraint(close, [audit, Status.Closed, Basis.System, actor]);
      await expectConstraint("UPDATE sasco.inventory_audit_discrepancies SET status=$2,resolved_at=now(),resolved_by=$3 WHERE id=$1", [discrepancy, Resolution.Accepted, actor]);
      await client.query("UPDATE sasco.inventory_audit_discrepancies SET status=$2,reason_code=$3,resolved_at=now(),resolved_by=$4 WHERE id=$1", [discrepancy, Resolution.Accepted, Reason.UnpaidExit, actor]);
      await client.query("SAVEPOINT actual_handover");
      await client.query("UPDATE sasco.inventory_audit_lines SET handover_quantity=1 WHERE audit_id=$1", [audit]);
      await expectConstraint(close, [audit, Status.Closed, Basis.AdjustedActual, actor]);
      await client.query("ROLLBACK TO SAVEPOINT actual_handover");
      await client.query("RELEASE SAVEPOINT actual_handover");
    });
    await t.test("blocks EPC/summary mismatch before closing", async () => {
      await client.query("SAVEPOINT bad_count");
      await client.query("UPDATE sasco.inventory_audit_lines SET actual_quantity=2 WHERE audit_id=$1", [audit]);
      await expectConstraint(close, [audit, Status.Closed, Basis.System, actor]);
      await client.query("ROLLBACK TO SAVEPOINT bad_count");
      await client.query("RELEASE SAVEPOINT bad_count");
    });
    await t.test("same SKU quantity cannot conceal a substituted handover EPC", async () => {
      await client.query("SAVEPOINT substituted_epc");
      await client.query("UPDATE sasco.inventory_audit_tags SET tag_id=$3,epc=$4 WHERE audit_id=$1 AND snapshot_kind=$2 AND tag_id=$5",
        [audit, Snapshot.Handover, tags[2], epcs[2], tags[1]]);
      await expectConstraint(close, [audit, Status.Closed, Basis.System, actor]);
      await client.query("ROLLBACK TO SAVEPOINT substituted_epc");
      await client.query("RELEASE SAVEPOINT substituted_epc");
    });
    await t.test("actual handover succeeds only after approved adjustment is linked to stock ledger", async () => {
      await client.query("SAVEPOINT adjusted_handover");
      const adjustment = randomUUID(), movement = randomUUID();
      await client.query(`INSERT INTO sasco.inventory_audit_adjustments
        (id,audit_id,discrepancy_id,quantity_change,reason,created_by,updated_by)
        VALUES ($1,$2,$3,-1,'Confirmed missing item',$4,$4)`, [adjustment, audit, discrepancy, actor]);
      await expectConstraint(close, [audit, Status.Closed, Basis.System, actor]);
      await client.query("UPDATE sasco.inventory_audit_adjustments SET status=$2,reviewed_at=now(),reviewed_by=$3 WHERE id=$1", [adjustment, Adjustment.Approved, actor]);
      await client.query("UPDATE sasco.inventory_audit_lines SET handover_quantity=1 WHERE audit_id=$1", [audit]);
      await client.query("DELETE FROM sasco.inventory_audit_tags WHERE audit_id=$1 AND snapshot_kind=$2 AND tag_id=$3", [audit, Snapshot.Handover, tags[1]]);
      await expectConstraint(close, [audit, Status.Closed, Basis.AdjustedActual, actor]);
      await client.query(`INSERT INTO sasco.inventory_movements
        (id,warehouse_id,sku_id,type,quantity_change,quantity_after,ref_type,ref_id,created_by,updated_by)
        VALUES ($1,$2,$3,$4,-1,1,$5,$6,$7,$7)`, [movement, warehouse, sku, LedgerType.Adjustment, Reference.Audit, audit, actor]);
      await client.query("UPDATE sasco.inventory_audit_adjustments SET status=$2,applied_at=now(),applied_by=$3,movement_id=$4 WHERE id=$1",
        [adjustment, Adjustment.Applied, actor, movement]);
      await client.query(close, [audit, Status.Closed, Basis.AdjustedActual, actor]);
      assert.equal((await client.query("SELECT handover_quantity FROM sasco.inventory_audit_lines WHERE audit_id=$1", [audit])).rows[0].handover_quantity, 1);
      await client.query("ROLLBACK TO SAVEPOINT adjusted_handover");
      await client.query("RELEASE SAVEPOINT adjusted_handover");
    });
    await client.query(close, [audit, Status.Closed, Basis.System, actor]);
    await t.test("closed results are immutable; contiguous next shift can inherit handover", async () => {
      await expectConstraint("UPDATE sasco.inventory_audit_lines SET actual_quantity=2 WHERE audit_id=$1", [audit]);
      await expectConstraint("DELETE FROM sasco.inventory_audit_scan_reads WHERE audit_id=$1", [audit]);
      await expectConstraint("UPDATE sasco.inventory_audits SET note='changed' WHERE id=$1", [audit]);
      const next = randomUUID();
      await client.query(`INSERT INTO sasco.inventory_audits
        (id,code,warehouse_id,shift_id,business_date,giver_id,created_by,updated_by)
        VALUES ($1,$2,$3,$4,'2026-11-14',$5,$5,$5)`, [next,`NEXT_${suffix}`,warehouse,shift,actor]);
      await client.query(`UPDATE sasco.inventory_audits SET status=$2,started_at='2026-11-13T09:00Z',
        opened_at=now(),opening_source=$3,previous_audit_id=$4 WHERE id=$1`, [next,Status.Working,Opening.PreviousHandover,audit]);
      const event = randomUUID();
      await client.query("INSERT INTO sasco.inventory_audit_events(id,audit_id,event_type,created_by,updated_by) VALUES ($1,$2,$3,$4,$4)", [event, audit, Event.Closed, actor]);
      await expectConstraint("DELETE FROM sasco.inventory_audit_events WHERE id=$1", [event]);
    });
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
