const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { resolve } = require('node:path');
require('reflect-metadata');
process.loadEnvFile(resolve(__dirname, '../.env'));
const { Client } = require('pg');
const { PosService } = require('../.test-build/features/pos/pos.service');
const { PosController } = require('../.test-build/features/pos/pos.controller');
const { Permission, WarehouseType, PosCardEntryMode, PosOrderStatus, PosPaymentStatus, PosPaymentMethod } = require('../.test-build/admin/keys');

test('controller + PostgreSQL round trip: tap, chip and swipe persist and are readable on the same attempt (rollback)', async () => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    const userId = randomUUID(), warehouseId = randomUUID(), suffix = randomUUID().slice(0, 8);
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,'Card reader test',$2,'x')", [userId, `${suffix}@test.invalid`]);
    await client.query('INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,$3,$4)', [warehouseId, `CR-${suffix}`, 'Card reader test', WarehouseType.Store]);
    const actor = { id: userId, warehouseIds: [warehouseId], permissions: [Permission.PosSell] };
    const service = new PosService({ pool: client, transaction: run => run(client) }, { checkOrder() { throw new Error('Reader POC must never call bank gateway'); } });
    const controller = new PosController(service);
    for (const entryMode of Object.values(PosCardEntryMode)) {
      const orderId = randomUUID(), attemptId = randomUUID();
      const cardRead = entryMode === PosCardEntryMode.Swipe
        ? { entryMode, maskedPan: '**** **** **** 1234' }
        : { entryMode, aid: 'A0000007271010', label: 'NAPAS Debit' };
      await client.query(`INSERT INTO sasco.sales_orders(id,code,warehouse_id,cashier_id,status,currency,total_amount,created_by,updated_by)
        VALUES ($1,$2,$3,$4,$5,'VND',10000,$4,$4)`, [orderId, `CR-${suffix}-${entryMode}`, warehouseId, userId, PosOrderStatus.PendingPayment]);
      await client.query(`INSERT INTO sasco.sales_payment_attempts(id,order_id,method,payment_method,amount,status,provider_response,created_by,updated_by)
        VALUES ($1,$2,$3,$3,10000,$4,$5::jsonb,$6,$6)`, [attemptId, orderId, PosPaymentMethod.Card, PosPaymentStatus.Pending, JSON.stringify({ deviceReference: suffix }), userId]);
      const response = await controller.simulatePayment({ user: actor }, orderId, attemptId, { success: true, cardRead });
      assert.equal(response.isSimulated, true);
      assert.equal(response.status, PosOrderStatus.Paid);
      assert.equal(response.payments[0].id, attemptId);
      assert.equal(response.payments[0].status, PosPaymentStatus.Success);
      assert.deepEqual(response.payments[0].cardRead, cardRead);
      assert.equal(response.payments[0].accountMasked, cardRead.maskedPan ?? null);
      assert.equal(response.payments[0].paymentChannel, entryMode);
      const stored = (await client.query('SELECT provider_response FROM sasco.sales_payment_attempts WHERE id=$1', [attemptId])).rows[0].provider_response;
      assert.deepEqual(stored, { deviceReference: suffix, cardRead, isSimulated: true });
      const reread = await controller.getOrder({ user: actor }, orderId);
      assert.deepEqual(reread.payments[0].cardRead, cardRead);
      const listed = await controller.listPayments({ user: actor }, { orderId, warehouseId });
      assert.equal(listed.total, 1);
      assert.deepEqual(listed.items[0].cardRead, cardRead);
      assert.equal('providerMeta' in listed.items[0], false);
      assert.throws(() => controller.simulatePayment({ user: actor }, orderId, attemptId, { success: true, cardRead: { ...cardRead, pan: '4111111111111111' } }));
      await assert.rejects(() => controller.simulatePayment({ user: actor }, orderId, attemptId, { success: true, cardRead }));
      const unchanged = (await client.query('SELECT provider_response FROM sasco.sales_payment_attempts WHERE id=$1', [attemptId])).rows[0].provider_response;
      assert.deepEqual(unchanged, stored);
    }
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
