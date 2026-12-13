import test from 'node:test';
import assert from 'node:assert/strict';
import { signSession, verifySession, handleSession, gateAi, originAllowed, handleConfig } from '../src/session.js';

test('session ký/kiểm: đúng IP, hết hạn, sai chữ ký', async () => {
  const t = await signSession('k', '1.1.1.1', 1000);
  assert.ok(await verifySession('k', t, '1.1.1.1', 2000));
  assert.equal(await verifySession('k', t, '2.2.2.2', 2000), null);
  assert.equal(await verifySession('k', t, '1.1.1.1', 1000 + 7200e3 + 1), null);
  assert.equal(await verifySession('khac', t, '1.1.1.1', 2000), null);
  assert.equal(await verifySession('k', 'a.b.c', '1.1.1.1'), null);
});

test('handleSession: thiếu secret → bỏ qua; Turnstile ok → set-cookie htb_s', async () => {
  assert.equal((await (await handleSession(new Request('https://x.test/api/session', { method: 'POST' }), {})).json()).skipped, true);
  const mk = () => new Request('https://x.test/api/session', { method: 'POST', headers: { origin: 'https://x.test' }, body: JSON.stringify({ token: 't' }) });
  const ok = await handleSession(mk(), { TURNSTILE_SECRET: 's' }, async () => new Response('{"success":true}'));
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /^htb_s=/);
  const bad = await handleSession(mk(), { TURNSTILE_SECRET: 's' }, async () => new Response('{"success":false}'));
  assert.equal(bad.status, 403);
});

test('gateAi: bỏ qua khi chưa có secret; cookie hợp lệ qua cổng', async () => {
  assert.deepEqual(await gateAi(new Request('https://x.test/'), {}), { sid: undefined });
  const c = await signSession('s', 'anon');
  const r = new Request('https://x.test/api/lesson', { headers: { origin: 'https://x.test', cookie: `htb_s=${c}` } });
  assert.ok((await gateAi(r, { TURNSTILE_SECRET: 's' })).sid);
  assert.ok(originAllowed(new Request('https://x.test/', { headers: { origin: 'http://localhost:8787' } })));
  assert.equal((await (await Promise.resolve(handleConfig({}))).json()).turnstileSitekey, '');
});
