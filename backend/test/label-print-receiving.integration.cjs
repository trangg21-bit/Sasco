const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname,"../.env"));
const { Client } = require("pg");
const { ReceiptsService } = require("../.test-build/features/receipts/receipts.service");
const { InventoryService } = require("../.test-build/features/inventory/inventory.service");
const { InventoryAuditService } = require("../.test-build/features/inventory-audits/inventory-audit.service");
const { MovementType } = require("../.test-build/features/inventory/entities/inventory.entity");
const { Permission, WarehouseType } = require("../.test-build/admin/keys");
const { RfidStatus } = require("../.test-build/features/rfid/entities/rfid-tag.entity");
const { assignLocations } = require("../.test-build/features/inventory-audits/dto/inventory-audit.dto");
const { RfidService } = require("../.test-build/features/rfid/rfid.service");
const { LabelPrintService } = require("../.test-build/features/rfid/label-print.service");
const { LabelTemplatesService } = require("../.test-build/features/label-templates/label-templates.service");
const { SkusService } = require("../.test-build/features/skus/skus.service");
const { printJobSchema } = require("../.test-build/features/rfid/label-print.dto");

test("print preparation, real EPC verification and receiving are separate; duplicate/foreign EPCs cannot add stock (rollback)",async()=>{
  const c=new Client({connectionTimeoutMillis:10000});await c.connect();await c.query("BEGIN");
  let sequence=0;
  const db={pool:c,async transaction(run){const save=`labels_${++sequence}`;await c.query(`SAVEPOINT ${save}`);try{const out=await run(c);await c.query(`RELEASE SAVEPOINT ${save}`);return out;}catch(e){await c.query(`ROLLBACK TO SAVEPOINT ${save}`);await c.query(`RELEASE SAVEPOINT ${save}`);throw e;}}};
  try{
    const suffix=randomBytes(5).toString("hex"),user=randomUUID(),warehouse=randomUUID(),product=randomUUID(),sku=randomUUID(),otherSku=randomUUID(),template=randomUUID();
    await c.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES($1,'Print test',$2,'x')",[user,`${suffix}@test.invalid`]);
    await c.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES($1,$2,'Test','warehouse')",[warehouse,`W-${suffix}`]);
    await c.query("INSERT INTO sasco.products(id,code,name,unit,created_by,updated_by) VALUES($1,$2,'Product','Cái',$3,$3)",[product,`P-${suffix}`,user]);
    for(const [id,code] of [[sku,`S-${suffix}`],[otherSku,`X-${suffix}`]])await c.query("INSERT INTO sasco.skus(id,product_id,code,name,barcode,created_by,updated_by) VALUES($1,$2,$3,'Tên hàng',$4,$5,$5)",[id,product,code,`00${id.slice(0,8)}`,user]);
    const layout={elements:[{type:"name",x:2,y:2,visible:true},{type:"sku",x:2,y:5,visible:true},{type:"price",x:2,y:8,visible:true},{type:"barcode",x:2,y:12,visible:true},{type:"epc",x:2,y:24,visible:true}]};
    await c.query("INSERT INTO sasco.label_templates(id,code,name,width_mm,height_mm,layout,created_by,updated_by) VALUES($1,$2,'Tem test',70,30,$3,$4,$4)",[template,`L-${suffix}`,layout,user]);
    const actor={id:user,warehouseIds:[warehouse],permissions:[]};
    const skus=new SkusService(db,{}),labels=new LabelTemplatesService(db),rfid=new RfidService(db,labels,skus),print=new LabelPrintService(db,labels),receipts=new ReceiptsService(db,new InventoryService(db,skus),rfid,skus);
    const existingEpcs=[randomBytes(12).toString("hex").toUpperCase(),randomBytes(12).toString("hex").toUpperCase()];
    const input={skuId:sku,quantity:2,retailPrice:125000,labelTemplateId:template,epcs:existingEpcs};
    assert.equal(printJobSchema.safeParse({...input,quantity:1}).success,false);
    assert.equal(printJobSchema.safeParse({...input,epcs:[existingEpcs[0],existingEpcs[0]]}).success,false);
    let job=await print.create(actor,input);
    assert.equal(job.items.length,2);assert.equal(job.retailPrice,125000);assert.ok(job.barcode.startsWith("00"));
    assert.ok(job.items.every(i=>!i.verifiedAt&&i.status==="created"));
    job=await print.requestPrint(actor,job.id);
    assert.ok(job.printRequestedAt);assert.ok(job.items.every(i=>!i.verifiedAt),"mở hộp thoại in không phải xác minh EPC hoặc in thành công");
    await assert.rejects(print.get({...actor,id:randomUUID()},job.id),/Không tìm thấy/);
    await assert.rejects(print.create(actor,input),/EPC đã tồn tại/);
    const old=job.items[0];
    job=await print.replace(actor,job.id,{itemId:old.id,reason:"Tem hỏng",epc:randomBytes(12).toString("hex").toUpperCase()});
    assert.equal(job.items.find(i=>i.id===old.id).status,"void");
    await assert.rejects(print.verify(actor,job.id,old.epc),/EPC không thuộc/);
    const valid=job.items.find(i=>i.replacesId===old.id);
    job=await print.verify(actor,job.id,valid.epc);assert.ok(job.items.find(i=>i.id===valid.id).verifiedAt);
    // Same SKU can have many item EPCs and more than one print batch.
    const second=await print.create(actor,{...input,quantity:1,epcs:undefined});assert.equal(second.items.length,1);
    const draft=async(quantity=2)=>receipts.create(actor,{warehouseId:warehouse,supplierName:"NCC",receiptDate:"2026-11-18",invoiceNo:null,note:"",lines:[{skuId:sku,quantity,unitCost:20000,lotNo:null,expiryDate:null}]});
    const receipt=await draft(), competing=await draft();
    await assert.rejects(receipts.complete(actor,receipt.id),/Cần quét/);
    await assert.rejects(receipts.receive(actor,receipt.id,"AABBCCDD"),/chưa được gán/);
    await assert.rejects(receipts.receive(actor,receipt.id,old.epc),/Tem đã nhập kho/);
    const wrong=await print.create(actor,{...input,skuId:otherSku,quantity:1,epcs:undefined});
    await assert.rejects(receipts.receive(actor,receipt.id,wrong.items[0].epc),/không nằm trong phiếu/);
    assert.equal((await receipts.receive(actor,receipt.id,valid.epc)).length,1);
    assert.equal((await receipts.receive(actor,receipt.id,valid.epc)).length,1,"quét trùng không tăng số lượng");
    await assert.rejects(receipts.receive(actor,competing.id,valid.epc),/phiếu khác/);
    await assert.rejects(print.replace(actor,job.id,{itemId:valid.id,reason:"Tem hỏng"}),/đang được quét/);
    const editInput={warehouseId:warehouse,supplierName:"NCC sửa",receiptDate:"2026-11-18",invoiceNo:null,note:"Sửa và quét lại",lines:[{skuId:sku,quantity:2,unitCost:20000,lotNo:null,expiryDate:null}]};
    await assert.rejects(receipts.update(actor,receipt.id,{...editInput,lines:[{...editInput.lines[0],skuId:randomUUID()}]}));
    assert.equal((await receipts.reads(actor,receipt.id)).length,1,"lưu sửa lỗi phải giữ nguyên EPC đã quét");
    const edited=await receipts.update(actor,receipt.id,editInput);
    assert.equal(edited.status,"draft");assert.equal(edited.supplierName,"NCC sửa");
    assert.equal((await receipts.reads(actor,receipt.id)).length,0,"lưu sửa phải xóa toàn bộ lượt quét cũ");
    assert.notEqual(edited.lines[0].id,receipt.lines[0].id);
    assert.equal(edited.lines[0].receivedQuantity,null);
    assert.equal(Number((await c.query("SELECT count(*) FROM sasco.receipt_tag_reads r JOIN sasco.rfid_tags t ON t.id=r.tag_id WHERE t.epc=$1 AND r.reserved",[valid.epc])).rows[0].count),0);
    const untouchedTag=(await c.query("SELECT status,warehouse_id FROM sasco.rfid_tags WHERE epc=$1",[valid.epc])).rows[0];
    assert.equal(untouchedTag.status,"created");assert.equal(untouchedTag.warehouse_id,null);
    await assert.rejects(receipts.complete(actor,receipt.id),/Cần quét/);
    assert.equal((await receipts.receive(actor,competing.id,valid.epc)).length,1,"EPC đã giải phóng có thể nhận vào phiếu khác");
    await receipts.update(actor,competing.id,editInput);
    const rescanned=await receipts.receive(actor,receipt.id,valid.epc);
    assert.equal(rescanned.length,1);assert.equal(rescanned[0].lineId,edited.lines[0].id,"quét lại phải gắn với dòng mới");
    await assert.rejects(receipts.complete(actor,receipt.id),/lý do chênh lệch/);
    const done=await receipts.complete(actor,receipt.id,"Thiếu một món, đã kiểm tra");
    assert.equal(done.totalQuantity,1);assert.equal(done.totalAmount,20000);assert.equal(done.lines[0].quantity,2);assert.equal(done.lines[0].receivedQuantity,1);assert.equal(done.lines[0].lineAmount,20000);
    const balance=async()=>Number((await c.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2",[warehouse,sku])).rows[0].quantity);
    assert.equal(await balance(),1);
    await assert.rejects(receipts.update(actor,receipt.id,editInput),/Chỉ sửa được phiếu ở trạng thái Nháp/);
    assert.equal((await receipts.reads(actor,receipt.id)).length,1,"không xóa EPC của phiếu hoàn tất");
    await receipts.complete(actor,receipt.id);assert.equal(await balance(),1,"gọi hoàn tất lần hai không cộng tồn lần hai");
    assert.equal(Number((await c.query("SELECT count(*) FROM sasco.inventory_movement_tag_links l JOIN sasco.inventory_movements m ON m.id=l.movement_id WHERE m.ref_id=$1",[receipt.id])).rows[0].count),1);
    await assert.rejects(receipts.receive(actor,competing.id,valid.epc),/Tem đã nhập kho/);
    await receipts.reverse(actor,receipt.id,"Nhập nhầm");assert.equal(await balance(),0,"đảo theo số thực nhận");
    await assert.rejects(receipts.update(actor,receipt.id,editInput),/Chỉ sửa được phiếu ở trạng thái Nháp/);
    // Cancel releases reservations; another draft can receive the same still-created tag.
    const pending=await draft(1);await receipts.receive(actor,pending.id,second.items[0].epc);
    await receipts.cancel(actor,pending.id,"Hủy nháp");
    assert.equal((await receipts.receive(actor,competing.id,second.items[0].epc)).length,1);

    const store = randomUUID(), shelf = randomUUID();
    await c.query("INSERT INTO sasco.warehouses(id,code,name,type) VALUES($1,$2,'Store test',$3)", [store, `ST-${suffix}`, WarehouseType.Store]);
    await c.query(`INSERT INTO sasco.warehouse_areas(id,warehouse_id,code,name,created_by,updated_by)
      VALUES($1,$2,'SHELF','Shelf test',$3,$3)`, [shelf,store,user]);
    const operator = { ...actor, warehouseIds: [warehouse, store], permissions: [Permission.ReceiptsRead, Permission.RfidWrite] };
    const locations = new InventoryAuditService(db, new InventoryService(db, skus));
    const epc = second.items[0].epc;
    const placement = assignLocations.parse({ receiptId: competing.id, warehouseId: store, areaId: shelf, epcs: [epc] });
    await assert.rejects(locations.assignLocations(operator, placement), /phiếu nhập đã hoàn tất/);
    await receipts.complete(actor, competing.id, "Thiếu một món, đã kiểm tra");
    await assert.rejects(locations.assignLocations({ ...operator, warehouseIds: [store] }, placement), /Không tìm thấy phiếu/);
    await assert.rejects(locations.assignLocations(operator, { ...placement, epcs: [epc, valid.epc] }), /Mọi EPC phải thuộc phiếu/);
    assert.equal(await balance(), 1);
    assert.deepEqual(await locations.assignLocations(operator, placement), { assigned: 1 });
    assert.deepEqual(await locations.assignLocations(operator, placement), { assigned: 1 });
    assert.equal(await balance(), 0);
    const storeBalance = await c.query("SELECT quantity FROM sasco.inventory_balances WHERE warehouse_id=$1 AND sku_id=$2", [store, sku]);
    assert.equal(storeBalance.rows[0].quantity, 1);
    const tagLocation = (await c.query(`SELECT t.status,t.warehouse_id,l.warehouse_id AS location_warehouse_id,l.area_id
      FROM sasco.rfid_tags t JOIN sasco.inventory_tag_locations l ON l.tag_id=t.id WHERE t.epc=$1`, [epc])).rows[0];
    assert.deepEqual(tagLocation, { status: RfidStatus.OnShelf, warehouse_id: store, location_warehouse_id: store, area_id: shelf });
    const ledger = (await c.query(`SELECT m.warehouse_id,m.quantity_change,l.area_id,t.epc FROM sasco.inventory_movements m
      JOIN sasco.inventory_movement_tag_links l ON l.movement_id=m.id JOIN sasco.rfid_tags t ON t.id=l.tag_id
      WHERE m.ref_id=$1 AND m.type=$2 ORDER BY m.quantity_change`, [competing.id, MovementType.Transfer])).rows;
    assert.deepEqual(ledger, [
      { warehouse_id: warehouse, quantity_change: -1, area_id: null, epc },
      { warehouse_id: store, quantity_change: 1, area_id: shelf, epc },
    ]);
    await assert.rejects(receipts.reverse(operator, competing.id, "Nhập nhầm"), /chuyển kho/);
  }finally{await c.query("ROLLBACK");await c.end();}
});
