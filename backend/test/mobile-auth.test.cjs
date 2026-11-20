const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { AuthController } = require('../.test-build/admin/auth.controller');
const { sessionToken } = require('../.test-build/admin/security');

test('mobile login returns the real session token with no-store and no cookie requirement', async () => {
  const token = 'a'.repeat(64);
  const user = { id: 'user-id' };
  const controller = new AuthController({ login: async () => ({ token, user }) });
  const headers = {};
  const result = await controller.mobileLogin({ email: 'test@example.com', password: 'example-password' }, { setHeader: (key, value) => { headers[key] = value; } });
  assert.deepEqual(result, { user, token });
  assert.equal(headers['Cache-Control'], 'no-store');
  assert.equal(headers['Set-Cookie'], undefined);
});

test('browser login keeps its HttpOnly session cookie and does not expose the token in JSON', async () => {
  const token = 'b'.repeat(64);
  const user = { id: 'user-id' };
  const controller = new AuthController({ login: async () => ({ token, user }) });
  const headers = {};
  const result = await controller.login({ email: 'test@example.com', password: 'example-password' }, { setHeader: (key, value) => { headers[key] = value; } });
  assert.deepEqual(result, { user });
  assert.ok(headers['Set-Cookie'].includes('HttpOnly'));
});

test('explicit mobile Bearer token takes priority over an obsolete browser cookie', () => {
  assert.equal(sessionToken({ headers: { authorization: 'Bearer current-session', cookie: 'sasco_session=obsolete' } }), 'current-session');
  assert.equal(sessionToken({ headers: { cookie: 'other=x; sasco_session=browser-session' } }), 'browser-session');
  assert.equal(sessionToken({ headers: {} }), '');
});
