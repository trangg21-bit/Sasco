const {test}=require('node:test');
const assert=require('node:assert/strict');
require('reflect-metadata');
const {simulatePaymentSchema}=require('../.test-build/features/pos/dto/pos.dto');
const {PosService}=require('../.test-build/features/pos/pos.service');
const {readCardMetadata}=require('../.test-build/features/pos/card-read');
const {Permission,PosCardEntryMode,PosOrderStatus,PosPaymentMethod,PosPaymentStatus}=require('../.test-build/admin/keys');

test('card metadata: compatible POC request and all three readers, rejecting raw card data',()=>{
  assert.equal(simulatePaymentSchema.safeParse({success:true}).success,true);
  for(const entryMode of Object.values(PosCardEntryMode)){
    const cardRead=entryMode===PosCardEntryMode.Swipe?{entryMode,maskedPan:'**** **** **** 1234'}:{entryMode,aid:'A0000007271010',label:'NAPAS Debit'};
    assert.equal(simulatePaymentSchema.safeParse({success:true,cardRead}).success,true);
    for(const extra of [{pan:'4111111111111111'},{track2:'4111111111111111=3001'},{maskedPan:'4111111111111111'},{aid:'4111111111111111'},{label:'4111111111111111'},{label:'4111 1111 1111 1111'}])
      assert.equal(simulatePaymentSchema.safeParse({success:true,cardRead:{...cardRead,...extra}}).success,false);
  }
  assert.equal(simulatePaymentSchema.safeParse({success:true,cardRead:{entryMode:PosCardEntryMode.Chip}}).success,false);
});

function scenario(attemptStatus=PosPaymentStatus.Pending){
  const writes=[];
  const client={query:async(sql,params=[])=>{
    if(sql.includes('SELECT * FROM sasco.sales_orders'))return {rows:[{id:'order',warehouse_id:'warehouse',status:PosOrderStatus.PendingPayment,code:'POC-READER'}]};
    if(sql.includes('SELECT * FROM sasco.sales_payment_attempts'))return {rows:[{id:'attempt',method:PosPaymentMethod.Card,status:attemptStatus}]};
    if(sql.includes('SELECT t.epc'))return {rows:[]};
    if(sql.includes('SELECT id FROM sasco.inventory_source_events'))return {rows:[{id:'source'}]};
    if(sql.trim().startsWith('UPDATE')){writes.push({sql,params});return {rows:[],rowCount:1};}
    throw new Error('Unexpected query');
  }};
  const service=new PosService({transaction:fn=>fn(client)},{checkOrder:()=>{throw new Error('Reader POC must not call bank gateway');}});
  service.getOrder=async()=>({id:'order',status:PosOrderStatus.Paid});
  return {service,writes,actor:{id:'actor',permissions:[Permission.PosSell],warehouseIds:['warehouse']}};
}
test('POC persists masked reader metadata and returns explicitly simulated success',async()=>{
  for (const entryMode of Object.values(PosCardEntryMode)) {
    const {service,writes,actor}=scenario();
    const cardRead=entryMode===PosCardEntryMode.Swipe
      ? {entryMode,maskedPan:'**** **** **** 1234'}
      : {entryMode,aid:'A0000007271010',label:'NAPAS Debit'};
    const response=await service.simulatePayment(actor,'order','attempt',simulatePaymentSchema.parse({success:true,cardRead}));
    assert.equal(response.isSimulated,true);
    const metadata=writes.find(q=>q.sql.includes('provider_account_masked=$2'));
    assert.ok(metadata);assert.equal(metadata.params[1],cardRead.maskedPan??null);
    assert.equal(metadata.params[2],entryMode);
    assert.deepEqual(JSON.parse(metadata.params[3]),{cardRead,isSimulated:true});
  }
});
test('already processed attempt cannot overwrite metadata or repeat success',async()=>{
  const {service,writes,actor}=scenario(PosPaymentStatus.Success);
  await assert.rejects(()=>service.simulatePayment(actor,'order','attempt',simulatePaymentSchema.parse({success:true,cardRead:{entryMode:PosCardEntryMode.Chip,aid:'A0000007271010'}})));
  assert.equal(writes.length,0);
});

test('read responses expose validated metadata only, including legacy rows without metadata',()=>{
  const cardRead={entryMode:PosCardEntryMode.Chip,aid:'a0000007271010',label:'NAPAS Debit'};
  assert.deepEqual(readCardMetadata({cardRead}),{...cardRead,aid:'A0000007271010'});
  for (const value of [null,{},[],{cardRead:{entryMode:PosCardEntryMode.Swipe,maskedPan:'4111111111111111'}},
    {cardRead:{...cardRead,track2:'4111111111111111=3001'}}]) assert.equal(readCardMetadata(value),null);
});
