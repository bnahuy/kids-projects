import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const req = (body, method = 'POST') =>
  new Request('https://x.test/api/plan', { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const assets = { fetch: async () => new Response('<html>ok</html>') };

test('AI lỗi -> trả plan từ khoá', async () => {
  const env = { ASSETS: assets, AI: { run: async () => { throw new Error('quota'); } } };
  const r = await worker.fetch(req({ text: 'Vòng tuần hoàn của nước' }), env, {});
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.plan.source, 'keyword');
  assert.ok(j.plan.items.length > 3);
});

test('không có binding AI -> vẫn trả plan', async () => {
  const r = await worker.fetch(req({ text: 'Hệ mặt trời' }), { ASSETS: assets }, {});
  assert.equal((await r.json()).plan.preset, 'solar');
});

test('AI trả JSON hợp lệ (kèm rác) -> được làm sạch', async () => {
  const env = {
    ASSETS: assets,
    AI: { run: async () => ({ response: 'Đây là kết quả: {"title":"Sân trường","style":"board","ground":"grass","sky":"day","items":[{"type":"school"},{"type":"ufo","label":"Đĩa bay"}]} xong' }) },
  };
  const r = await worker.fetch(req({ text: 'sân trường' }), env, {});
  const j = await r.json();
  assert.equal(j.plan.source, 'ai');
  assert.equal(j.plan.items[1].type, 'custom');
});

test('AI trả rác -> fallback', async () => {
  const env = { ASSETS: assets, AI: { run: async () => ({ response: 'xin lỗi tôi không biết' }) } };
  const j = await (await worker.fetch(req({ text: 'Thành phố của em' }), env, {})).json();
  assert.equal(j.plan.source, 'keyword');
});

test('AI quá 8 giây -> fallback (mô phỏng timer)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = { ASSETS: assets, AI: { run: () => new Promise(() => {}) } };
  const p = worker.fetch(req({ text: 'đáy biển' }), env, {});
  await new Promise((r) => setImmediate(r));
  t.mock.timers.tick(8001);
  const j = await (await p).json();
  assert.equal(j.plan.source, 'keyword');
});

test('input rỗng / sai method / route lạ', async () => {
  const env = { ASSETS: assets };
  assert.equal((await worker.fetch(req({ text: '  ' }), env, {})).status, 400);
  assert.equal((await worker.fetch(req(null, 'GET'), env, {})).status, 405);
  assert.equal((await worker.fetch(new Request('https://x.test/api/nope'), env, {})).status, 404);
  assert.equal(await (await worker.fetch(new Request('https://x.test/'), env, {})).text(), '<html>ok</html>');
});
