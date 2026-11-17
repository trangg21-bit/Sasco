const { Client } = require('../node_modules/pg');
const { randomUUID } = require('node:crypto');
process.loadEnvFile(__dirname + '/../.env');

async function run() {
  const c = new Client({
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD
  });

  await c.connect();
  console.log('Connected to DB');

  try {
    await c.query('BEGIN');

    const adminUser = (await c.query("SELECT id FROM sasco.users WHERE email = 'admin@gmail.com'")).rows[0];
    const actorId = adminUser ? adminUser.id : (await c.query('SELECT id FROM sasco.users LIMIT 1')).rows[0].id;

    const t2Wh = (await c.query("SELECT id FROM sasco.warehouses WHERE code = 'CHMTT2'")).rows[0];
    const warehouseId = t2Wh.id;

    // Find area "Quầy Bánh Kẹo"
    let area = (await c.query("SELECT id FROM sasco.warehouse_areas WHERE warehouse_id = $1 AND (code ILIKE '%BK%' OR name ILIKE '%Bánh%') LIMIT 1", [warehouseId])).rows[0];
    if (!area) {
      const areaId = randomUUID();
      await c.query("INSERT INTO sasco.warehouse_areas(id, warehouse_id, code, name, active, created_by, updated_by) VALUES ($1,$2,'CHMTT2-QBK','Quầy Bánh Kẹo',true,$3,$3)",
        [areaId, warehouseId, actorId]);
      area = { id: areaId };
    }
    const areaId = area.id;

    // 1. Create Unit and Group if not exists
    let unitHop = (await c.query("SELECT id FROM sasco.units WHERE code = 'HOP'")).rows[0];
    if (!unitHop) {
      const uId = randomUUID();
      await c.query("INSERT INTO sasco.units(id, code, name, symbol, description, active, created_by, updated_by) VALUES ($1,'HOP','Hộp','hộp','',true,$2,$2)", [uId, actorId]);
      unitHop = { id: uId };
    }

    let unitHu = (await c.query("SELECT id FROM sasco.units WHERE code = 'HU'")).rows[0];
    if (!unitHu) {
      const uId = randomUUID();
      await c.query("INSERT INTO sasco.units(id, code, name, symbol, description, active, created_by, updated_by) VALUES ($1,'HU','Hũ','hũ','',true,$2,$2)", [uId, actorId]);
      unitHu = { id: uId };
    }

    let unitLon = (await c.query("SELECT id FROM sasco.units WHERE code = 'LON'")).rows[0];
    if (!unitLon) {
      const uId = randomUUID();
      await c.query("INSERT INTO sasco.units(id, code, name, symbol, description, active, created_by, updated_by) VALUES ($1,'LON','Lon','lon','',true,$2,$2)", [uId, actorId]);
      unitLon = { id: uId };
    }

    // Product type
    let prodType = (await c.query("SELECT id FROM sasco.product_types WHERE code = 'TP'")).rows[0];
    if (!prodType) {
      const ptId = randomUUID();
      await c.query("INSERT INTO sasco.product_types(id, code, name, description, sort_order, active, created_by, updated_by) VALUES ($1, 'TP', 'Thực phẩm', 'Thực phẩm bánh kẹo đồ uống', 2, true, $2, $2)", [ptId, actorId]);
      prodType = { id: ptId };
    }

    let groupBk = (await c.query("SELECT id FROM sasco.product_groups WHERE code = 'BK'")).rows[0];
    if (!groupBk) {
      const gId = randomUUID();
      await c.query("INSERT INTO sasco.product_groups(id, product_type_id, code, name, description, active, created_by, updated_by) VALUES ($1,$2,'BK','Bánh Kẹo & Socola','',true,$3,$3)", [gId, prodType.id, actorId]);
      groupBk = { id: gId };
    }

    let groupDs = (await c.query("SELECT id FROM sasco.product_groups WHERE code = 'DS'")).rows[0];
    if (!groupDs) {
      const gId = randomUUID();
      await c.query("INSERT INTO sasco.product_groups(id, product_type_id, code, name, description, active, created_by, updated_by) VALUES ($1,$2,'DS','Đặc Sản Việt Nam','',true,$3,$3)", [gId, prodType.id, actorId]);
      groupDs = { id: gId };
    }

    // 2. Define 5 Products and SKUs
    const productDefs = [
      {
        prodCode: 'PROD-FERRERO',
        prodName: 'Bánh Socola Ferrero Rocher 16 viên',
        unit: 'Hộp',
        unitId: unitHop.id,
        groupId: groupBk.id,
        groupName: 'Bánh Kẹo & Socola',
        skuCode: 'SKU-FERRERO',
        skuName: 'Socola Ferrero Rocher 16 viên (200g)',
        barcode: '8000500003787',
        qty: 20,
        soldQty: 2,
        prefix: 'FER'
      },
      {
        prodCode: 'PROD-MERCI',
        prodName: 'Kẹo Socola Merci Finest Selection 250g',
        unit: 'Hộp',
        unitId: unitHop.id,
        groupId: groupBk.id,
        groupName: 'Bánh Kẹo & Socola',
        skuCode: 'SKU-MERCI',
        skuName: 'Socola Merci Finest Selection 250g',
        barcode: '4014400901178',
        qty: 15,
        soldQty: 0,
        prefix: 'MER'
      },
      {
        prodCode: 'PROD-XYLITOL',
        prodName: 'Kẹo Cao Su Lotte Xylitol Bạc Hà 58g',
        unit: 'Hũ',
        unitId: unitHu.id,
        groupId: groupBk.id,
        groupName: 'Bánh Kẹo & Socola',
        skuCode: 'SKU-XYLITOL',
        skuName: 'Kẹo Cao Su Lotte Xylitol Fresh Mint 58g',
        barcode: '8936036010041',
        qty: 25,
        soldQty: 3,
        prefix: 'XYL'
      },
      {
        prodCode: 'PROD-CASHEW',
        prodName: 'Hạt Điều Rang Muối Vỏ Lụa SASCO 500g',
        unit: 'Lon',
        unitId: unitLon.id,
        groupId: groupDs.id,
        groupName: 'Đặc Sản Việt Nam',
        skuCode: 'SKU-CASHEW',
        skuName: 'Hạt Điều Rang Muối SASCO Duty Free 500g',
        barcode: '8935049500125',
        qty: 18,
        soldQty: 1,
        prefix: 'CAS'
      },
      {
        prodCode: 'PROD-COFFEE',
        prodName: 'Cà Phê Rang Xay Trung Nguyên Legend 225g',
        unit: 'Hộp',
        unitId: unitHop.id,
        groupId: groupDs.id,
        groupName: 'Đặc Sản Việt Nam',
        skuCode: 'SKU-COFFEE',
        skuName: 'Cà Phê Trung Nguyên Legend Special Edition',
        barcode: '8935024141015',
        qty: 12,
        soldQty: 0,
        prefix: 'COF'
      }
    ];

    const seededItems = [];

    for (const p of productDefs) {
      let prod = (await c.query("SELECT id FROM sasco.products WHERE code = $1", [p.prodCode])).rows[0];
      let prodId = prod ? prod.id : randomUUID();
      if (!prod) {
        await c.query(`INSERT INTO sasco.products(id, code, name, unit, description, attributes, active, product_group_id, unit_id, created_by, updated_by)
          VALUES ($1, $2, $3, $4, '', '[]'::jsonb, true, $5, $6, $7, $7)`,
          [prodId, p.prodCode, p.prodName, p.unit, p.groupId, p.unitId, actorId]);
      }

      let sku = (await c.query("SELECT id FROM sasco.skus WHERE code = $1", [p.skuCode])).rows[0];
      let skuId = sku ? sku.id : randomUUID();
      if (!sku) {
        await c.query(`INSERT INTO sasco.skus(id, product_id, code, name, attributes, barcode, active, created_by, updated_by)
          VALUES ($1, $2, $3, $4, '{}'::jsonb, $5, true, $6, $6)`,
          [skuId, prodId, p.skuCode, p.skuName, p.barcode, actorId]);
      }

      // Generate RFID tags
      const tags = [];
      for (let i = 1; i <= p.qty; i++) {
        const epc = `E28011${p.prefix}${String(i).padStart(4, '0')}`;
        let tag = (await c.query("SELECT id FROM sasco.rfid_tags WHERE epc = $1", [epc])).rows[0];
        let tagId = tag ? tag.id : randomUUID();
        let initialStatus = 'in_stock';
        let initialWh = warehouseId;
        let voidReason = null;
        if (i === 8) { initialStatus = 'sold'; initialWh = null; }
        else if (i === 9) { initialStatus = 'created'; initialWh = null; }
        else if (i === 10 && p.prefix === 'FER') { initialStatus = 'void'; initialWh = null; voidReason = 'Hỏng chip trong quá trình bảo quản'; }
        else if (i === 10) { initialStatus = 'lost'; initialWh = null; }

        if (!tag) {
          await c.query(`INSERT INTO sasco.rfid_tags(id, epc, sku_id, status, warehouse_id, void_reason, created_by, updated_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
            [tagId, epc, skuId, initialStatus, initialWh, voidReason, actorId]);
        }
        // Assign location (only for in_stock or previous locations)
        if (initialWh) {
          await c.query(`INSERT INTO sasco.inventory_tag_locations(tag_id, warehouse_id, area_id, last_seen_at, device_code, created_by, updated_by)
            VALUES ($1, $2, $3, clock_timestamp(), 'AUDIT-INIT', $4, $4)
            ON CONFLICT (tag_id) DO UPDATE SET warehouse_id = EXCLUDED.warehouse_id, area_id = EXCLUDED.area_id`,
            [tagId, warehouseId, areaId, actorId]);
        }

        tags.push({ tagId, epc });
      }

      seededItems.push({
        ...p,
        skuId,
        tags
      });
    }

    console.log('Products, SKUs, RFID tags and Locations successfully created.');

    // 3. Find current active session or create one
    let audit = (await c.query("SELECT id, code FROM sasco.inventory_audits WHERE status NOT IN ('closed', 'cancelled') ORDER BY created_at DESC LIMIT 1")).rows[0];
    if (!audit) {
      console.log('No active audit found.');
      return;
    }
    const auditId = audit.id;
    console.log('Populating audit session:', audit.code, auditId);

    // Clean old lines & tags for this audit
    await c.query("DELETE FROM sasco.inventory_audit_movement_tags WHERE audit_id = $1", [auditId]);
    await c.query("DELETE FROM sasco.inventory_audit_movements WHERE audit_id = $1", [auditId]);
    await c.query("DELETE FROM sasco.inventory_audit_tags WHERE audit_id = $1", [auditId]);
    await c.query("DELETE FROM sasco.inventory_audit_lines WHERE audit_id = $1", [auditId]);

    // Insert lines & opening tags
    const soldTagsToRecord = [];

    for (const item of seededItems) {
      const lineId = randomUUID();
      await c.query(`INSERT INTO sasco.inventory_audit_lines(id, audit_id, sku_id, sku_code, product_name, group_name, unit_name,
        opening_quantity, receipt_quantity, return_quantity, sold_quantity, issue_quantity, adjustment_quantity, created_by, updated_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, 0, $9, 0, 0, $10, $10)`,
        [lineId, auditId, item.skuId, item.skuCode, item.prodName, item.groupName, item.unit, item.qty, item.soldQty, actorId]);

      // All tags are in opening
      for (const t of item.tags) {
        await c.query(`INSERT INTO sasco.inventory_audit_tags(id, audit_id, sku_id, tag_id, epc, snapshot_kind, tag_status, created_by, updated_by)
          VALUES ($1, $2, $3, $4, $5, 'opening', 'in_stock', $6, $6)`,
          [randomUUID(), auditId, item.skuId, t.tagId, t.epc, actorId]);
      }

      // Expected tags = remaining unsold tags
      const soldSubset = item.tags.slice(0, item.soldQty);
      const unsoldSubset = item.tags.slice(item.soldQty);

      for (const t of unsoldSubset) {
        await c.query(`INSERT INTO sasco.inventory_audit_tags(id, audit_id, sku_id, tag_id, epc, snapshot_kind, tag_status, created_by, updated_by)
          VALUES ($1, $2, $3, $4, $5, 'expected', 'in_stock', $6, $6)`,
          [randomUUID(), auditId, item.skuId, t.tagId, t.epc, actorId]);
      }

      for (const t of soldSubset) {
        soldTagsToRecord.push({
          skuId: item.skuId,
          tagId: t.tagId,
          epc: t.epc,
          prefix: item.prefix
        });
      }
    }

    // 4. Create sample Sale movements for Màn 2 ("Hàng bán trong ca")
    if (soldTagsToRecord.length > 0) {
      // Split into 2 bills
      const bill1Tags = soldTagsToRecord.filter(t => t.prefix === 'FER' || t.prefix === 'CAS');
      const bill2Tags = soldTagsToRecord.filter(t => t.prefix === 'XYL');

      const createSaleMovement = async (docCode, counterCode, operatorName, tags) => {
        // Group by sku
        const bySku = {};
        for (const t of tags) {
          bySku[t.skuId] = (bySku[t.skuId] || []).concat(t);
        }

        for (const [sId, skuTags] of Object.entries(bySku)) {
          const mId = randomUUID();
          await c.query(`INSERT INTO sasco.inventory_audit_movements(id, audit_id, sku_id, bucket, quantity_change, effective_at,
            source_system, source_type, source_id, source_line_id, document_code, counter_code, operator_name, created_by, updated_by)
            VALUES ($1, $2, $3, 'sale', $4, clock_timestamp() - interval '2 hours', 'POS', 'sale', $5, $5, $6, $7, $8, $9, $9)`,
            [mId, auditId, sId, -skuTags.length, randomUUID(), docCode, counterCode, operatorName, actorId]);

          for (const t of skuTags) {
            await c.query(`INSERT INTO sasco.inventory_audit_movement_tags(id, audit_id, movement_snapshot_id, sku_id, tag_id, epc, created_by, updated_by)
              VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
              [randomUUID(), auditId, mId, sId, t.tagId, t.epc, actorId]);
          }
        }
      };

      if (bill1Tags.length > 0) {
        await createSaleMovement('HD-POS-T2-0042', 'QUAY-01', 'Nguyễn Văn An', bill1Tags);
      }
      if (bill2Tags.length > 0) {
        await createSaleMovement('HD-POS-T2-0048', 'QUAY-02', 'Trần Thị Bích', bill2Tags);
      }
    }

    // 5. Update audit snapshot timestamp
    await c.query("UPDATE sasco.inventory_audits SET snapshot_at = clock_timestamp(), updated_at = clock_timestamp() WHERE id = $1", [auditId]);

    await c.query('COMMIT');
    console.log('Successfully seeded audit lines, opening tags, expected tags, and sales movements!');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error seeding audit data:', err);
  } finally {
    await c.end();
  }
}

run();
