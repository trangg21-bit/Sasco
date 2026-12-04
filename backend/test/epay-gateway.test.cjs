const { test } = require("node:test");
const assert = require("node:assert/strict");
require("reflect-metadata");
const { EpayGateway } = require("../.test-build/features/pos/epay.gateway");

test("retries transient ECONNRESET on EPAY token request and caches token", async () => {
  const gw = new EpayGateway();
  let calls = 0;
  gw.sendPostRequest = async (url) => {
    calls += 1;
    if (calls === 1) {
      throw Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" });
    }
    if (url.endsWith("/token")) {
      return { status: 200, bodyText: JSON.stringify({ token: "tok-1", expiresIn: 1200 }) };
    }
    return { status: 500, bodyText: "" };
  };

  const first = await gw.getToken();
  const second = await gw.getToken();
  assert.equal(first, "tok-1");
  assert.equal(second, "tok-1");
  assert.equal(calls, 2);
});

test("retries HTTP 502/503 gateway errors on EPAY requests", async () => {
  const gw = new EpayGateway();
  let calls = 0;
  gw.sendPostRequest = async () => {
    calls += 1;
    if (calls === 1) return { status: 502, bodyText: "Bad Gateway" };
    return { status: 200, bodyText: JSON.stringify({ token: "tok-retry", expiresIn: 600 }) };
  };

  const token = await gw.getToken();
  assert.equal(token, "tok-retry");
  assert.equal(calls, 2);
});

test("refreshes cached token when EPAY returns invalid token errorCode 62", async () => {
  const gw = new EpayGateway();
  gw.cachedToken = { value: "stale-tok", expiresAtMs: Date.now() + 600_000 };
  const sentTokens = [];
  gw.post = async (path, _msgType, _fields, token) => {
    if (path.endsWith("/token")) {
      return { token: "fresh-tok", expiresIn: 1200 };
    }
    sentTokens.push(token);
    if (sentTokens.length === 1) {
      return { errorCode: 62, errorDesc: "Token không hợp lệ" };
    }
    return { errorCode: 0, paymentUrl: "https://epay.test/qr", qrCode: "" };
  };

  const res = await gw.createQrOrder({ code: "ORD-1", total_amount: 100000 }, [], {
    returnUrl: "http://localhost:8080/pos",
    cancelUrl: "http://localhost:8080/pos",
    againUrl: "http://localhost:8080/pos",
  });
  assert.deepEqual(sentTokens, ["stale-tok", "fresh-tok"]);
  assert.equal(res.errorCode, 0);
});

test("treats EPAY check_status errorCode 60/61 as unpaid instead of failing", async () => {
  const gw = new EpayGateway();
  gw.cachedToken = { value: "tok-valid", expiresAtMs: Date.now() + 600_000 };
  gw.post = async () => ({ errorCode: 60, errorDesc: "Đơn hàng chưa được thanh toán" });

  const txns = await gw.checkOrder("ORD-1");
  assert.deepEqual(txns, []);
});
