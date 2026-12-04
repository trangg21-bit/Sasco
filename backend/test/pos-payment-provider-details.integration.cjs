const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname, "../.env"));
const { Client } = require("pg");
const { PosService } = require("../.test-build/features/pos/pos.service");
const { EpayPaymentStatus, EpayProvider } = require("../.test-build/features/pos/epay.gateway");
const { Permission, PosOrderStatus, PosPaymentMethod, PosPaymentStatus, WarehouseType } = require("../.test-build/admin/keys");

test("PosService persists and exposes EPAY processing state, QR payload, and bank/wallet details (rollback)", async () => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    const suffix = randomBytes(4).toString("hex").toUpperCase();
    const userId = randomUUID();
    const warehouseId = randomUUID();
    const orderId = randomUUID();
    const attemptId = randomUUID();
    const providerOrderCode = `SO-TEST-${suffix}-${attemptId.slice(0, 8)}`;

    await client.query(
      "INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,'POS Display Test',$2,'x')",
      [userId, `${suffix}@test.invalid`],
    );
    await client.query(
      "INSERT INTO sasco.warehouses(id,code,name,type) VALUES ($1,$2,$3,$4)",
      [warehouseId, `W${suffix}`, "Cửa hàng Test", WarehouseType.Store],
    );
    await client.query(
      `INSERT INTO sasco.sales_orders(id,code,warehouse_id,cashier_id,status,currency,total_amount,created_by,updated_by)
       VALUES ($1,$2,$3,$4,$5,'VND',587000,$4,$4)`,
      [orderId, `SO-TEST-${suffix}`, warehouseId, userId, PosOrderStatus.PendingPayment],
    );
    await client.query(
      `INSERT INTO sasco.sales_payment_attempts(
         id,order_id,method,payment_method,amount,status,provider,provider_order_code,
         qr_code,payment_url,qr_expires_at,provider_status,created_by,updated_by
       ) VALUES ($1,$2,$3,$3,587000,$4,$5,$6,'000201010212TEST','https://epay.test/pay',now() + interval '15 minutes',$7,$8,$8)`,
      [
        attemptId,
        orderId,
        PosPaymentMethod.Qr,
        PosPaymentStatus.Pending,
        EpayProvider.Name,
        providerOrderCode,
        EpayPaymentStatus.Unpaid,
        userId,
      ],
    );

    const dbStub = {
      pool: client,
      transaction: (run) => run(client),
    };
    const epayStub = {
      checkOrder: async () => [
        {
          orderCode: providerOrderCode,
          transCode: `EPAY-${suffix}`,
          transStatus: EpayPaymentStatus.Processing,
          totalAmount: 587000,
          bankCode: "VCB",
          bankName: "Vietcombank",
          paymentMethod: "04",
          accountNo: "****9988",
        },
      ],
    };

    const service = new PosService(dbStub, epayStub);
    const actor = { id: userId, warehouseIds: [warehouseId], permissions: [Permission.PosSell] };

    const afterProcessing = await service.checkEpayPayment(actor, orderId, attemptId);
    assert.equal(afterProcessing.status, PosOrderStatus.PendingPayment);
    assert.equal(afterProcessing.payments.length, 1);
    const attemptView = afterProcessing.payments[0];
    assert.equal(attemptView.providerStatus, EpayPaymentStatus.Processing);
    assert.equal(attemptView.qrCode, "000201010212TEST");
    assert.equal(attemptView.paymentUrl, "https://epay.test/pay");
    assert.equal(attemptView.bankCode, "VCB");
    assert.equal(attemptView.bankName, "Vietcombank");
    assert.equal(attemptView.paymentChannel, "04");

    // Verify paid update stores bank & masked account details cleanly
    const sourceEventId = randomUUID();
    await client.query(
      `INSERT INTO sasco.inventory_source_events(
         id, warehouse_id, source_system, source_id, payload_hash, bucket, document_code, effective_at, created_by, updated_by
       ) VALUES ($1, $2, 'POS_POC', $3, $4, 'sale', $3, now(), $5, $5)`,
      [sourceEventId, warehouseId, `SO-TEST-${suffix}`, `hash-${suffix}`, userId],
    );
    service._recordSaleInternal = async () => ({ id: sourceEventId });
    await service.applyEpayResult(
      providerOrderCode,
      `EPAY-${suffix}`,
      587000,
      EpayPaymentStatus.Paid,
      {
        bankCode: "VCB",
        bankName: "Vietcombank",
        paymentChannel: "04",
        accountMasked: "****9988",
        paidAt: new Date("2026-11-30T02:00:00.000Z"),
        meta: { bankCode: "VCB", transCode: `EPAY-${suffix}` },
      },
    );

    const afterPaid = await service.getOrder(actor, orderId);
    assert.equal(afterPaid.status, PosOrderStatus.Paid);
    assert.equal(afterPaid.payments[0].status, PosPaymentStatus.Success);
    assert.equal(afterPaid.payments[0].providerStatus, EpayPaymentStatus.Paid);
    assert.equal(afterPaid.payments[0].referenceCode, `EPAY-${suffix}`);
    assert.equal(afterPaid.payments[0].bankCode, "VCB");
    assert.equal(afterPaid.payments[0].bankName, "Vietcombank");
    assert.equal(afterPaid.payments[0].accountMasked, "****9988");
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
