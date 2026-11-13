const { test } = require("node:test");
const assert = require("node:assert/strict");
require("reflect-metadata");
const { OriginGuard } = require("../.test-build/admin/security");

const RequestKey = { Origin: "origin", Host: "host", ForwardedProtocol: "x-forwarded-proto" };
const invoke = (headers, remoteAddress = "127.0.0.1") => new OriginGuard().canActivate({
  switchToHttp: () => ({ getRequest: () => ({ method: "POST", headers, socket: { remoteAddress } }) }),
});

test("accepts same-origin POST through the internal nginx proxy", () => {
  assert.equal(invoke({ [RequestKey.Origin]: "http://10.0.229.55:31888", [RequestKey.Host]: "10.0.229.55:31888", [RequestKey.ForwardedProtocol]: "http" }), true);
});
test("accepts HTTPS forwarded by the loopback proxy", () => {
  assert.equal(invoke({ [RequestKey.Origin]: "https://sasco.example.com", [RequestKey.Host]: "sasco.example.com", [RequestKey.ForwardedProtocol]: "https" }), true);
});
test("rejects cross-origin POST through nginx", () => {
  assert.throws(() => invoke({ [RequestKey.Origin]: "https://untrusted.example", [RequestKey.Host]: "sasco.example.com", [RequestKey.ForwardedProtocol]: "https" }), error => error.getStatus() === 403);
});
test("does not trust forwarded protocol from a non-loopback client", () => {
  assert.throws(() => invoke({ [RequestKey.Origin]: "https://sasco.example.com", [RequestKey.Host]: "sasco.example.com", [RequestKey.ForwardedProtocol]: "https" }, "10.1.2.3"), error => error.getStatus() === 403);
});
