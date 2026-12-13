import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { LIMITS } from '../src/images.js';

// PNG 1x1 hợp lệ
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function mockKV(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    async get(k) { const v = m.get(k); return v && v.value !== undefined ? v.value : v ?? null; },
    async getWithMetadata(k) { const v = m.get(k); return v && v.value ? v : { value: null, metadata: null }; },
    async put(k, value, opts = {}) { m.set(k, opts.metadata ? { value: value instanceof Uint8Array ? value.buffer : value, metadata: opts.metadata } : String(value)); },
  };
}
function mockAI(impl) {
  const calls = [];
  return {
    calls,
    async run(model, input) {
      const form = await new Response(input.multipart.body, { headers: { 'content-type': input.multipart.contentType } }).formData();
      calls.push({ model, prompt: form.get('prompt'), width: form.get('width'), height: form.get('height'), seed: form.get('seed') });
      return impl ? impl() : { image: PNG_B64 };
    },
  };
}
const assets = { fetch: async () => new Response('ok') };
const get = (path, ip = '1.1.1.1') => new Request('https://x.test' + path, { headers: { 'cf-connecting-ip': ip } });
const stk = '/api/img/sticker?type=person&label=' + encodeURIComponent('Mẹ') + '&variant=adult';

test('sticker: tạo mới, lưu KV, lần 2 từ cache không gọi AI', async () => {
  const AI = mockAI();
  const env = { ASSETS: assets, AI, IMAGES: mockKV() };
  const r1 = await worker.fetch(get(stk), env, {});
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get('content-type'), 'image/png');
  assert.equal(r1.headers.get('x-cache'), 'MISS');
  assert.match(r1.headers.get('cache-control'), /immutable/);
  assert.equal(AI.calls.length, 1);
  assert.equal(AI.calls[0].model, '@cf/black-forest-labs/flux-2-klein-4b');
  assert.equal(AI.calls[0].width, '512');
  assert.equal(AI.calls[0].height, '512');
  assert.match(AI.calls[0].prompt, /young Vietnamese mother/);
  assert.ok(env.IMAGES.m.has('stk:v2:flux:person:me:adult'));
  const r2 = await worker.fetch(get(stk), env, {});
  assert.equal(r2.status, 200);
  assert.equal(r2.headers.get('x-cache'), 'HIT');
  assert.equal(AI.calls.length, 1);
  assert.equal((await r2.arrayBuffer()).byteLength, (await (await worker.fetch(get(stk), env, {})).arrayBuffer()).byteLength);
});

test('preview: plan base64url, 768x512, cache theo plan', async () => {
  const AI = mockAI();
  const env = { ASSETS: assets, AI, IMAGES: mockKV() };
  const plan = { title: 'T', ground: 'grass', sky: 'day', items: [{ type: 'house' }, { type: 'tree', count: 2 }] };
  const b64 = Buffer.from(JSON.stringify(plan)).toString('base64url');
  const r = await worker.fetch(get(`/api/img/preview?level=easy&plan=${b64}`), env, {});
  assert.equal(r.status, 200);
  assert.equal(AI.calls[0].width, '768');
  assert.equal(AI.calls[0].height, '512');
  assert.match(AI.calls[0].prompt, /classroom wooden desk/);
  await worker.fetch(get(`/api/img/preview?level=easy&plan=${b64}`), env, {});
  assert.equal(AI.calls.length, 1);
  await worker.fetch(get(`/api/img/preview?level=hard&plan=${b64}`), env, {});
  assert.equal(AI.calls.length, 2);
});

test('tham số sai -> 400; method sai -> 405; route lạ -> 404', async () => {
  const env = { ASSETS: assets, AI: mockAI(), IMAGES: mockKV() };
  assert.equal((await worker.fetch(get('/api/img/sticker?type=ufo'), env, {})).status, 400);
  assert.equal((await worker.fetch(get('/api/img/sticker?type=sign'), env, {})).status, 400);
  assert.equal((await worker.fetch(get('/api/img/sticker?type=tree&variant=A-B'), env, {})).status, 400);
  assert.equal((await worker.fetch(get('/api/img/preview?level=easy&plan=@@'), env, {})).status, 400);
  assert.equal((await worker.fetch(get('/api/img/preview?level=xx&plan=e30'), env, {})).status, 400);
  assert.equal((await worker.fetch(new Request('https://x.test' + stk, { method: 'POST' }), env, {})).status, 405);
  assert.equal((await worker.fetch(get('/api/img/nope'), env, {})).status, 404);
  assert.equal(env.AI.calls.length, 0);
});

test('lỗi 4006 -> 429, đặt cờ hết quota, các request sau không gọi AI', async () => {
  const AI = mockAI(() => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); });
  const env = { ASSETS: assets, AI, IMAGES: mockKV() };
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 4006);
  assert.equal(AI.calls.length, 1);
  const r2 = await worker.fetch(get('/api/img/sticker?type=tree'), env, {});
  assert.equal(r2.status, 429);
  assert.equal(AI.calls.length, 1, 'không gọi AI nữa');
  // ảnh đã cache vẫn phục vụ được
  const key = 'stk:v1:flower:x:default';
  env.IMAGES.m.set(key, { value: new Uint8Array([0x89, 0x50]).buffer, metadata: { ct: 'image/png' } });
  assert.equal((await worker.fetch(get('/api/img/sticker?type=flower'), env, {})).status, 200);
});

test('lỗi AI khác -> 502, không lưu cache', async () => {
  const env = { ASSETS: assets, AI: mockAI(() => { throw new Error('boom'); }), IMAGES: mockKV() };
  assert.equal((await worker.fetch(get(stk), env, {})).status, 502);
  assert.equal(env.IMAGES.m.has('stk:v2:flux:person:me:adult'), false);
});

test('AI trả rác (không phải ảnh) -> 502', async () => {
  const env = { ASSETS: assets, AI: mockAI(() => ({ image: btoa('hello') })), IMAGES: mockKV() };
  assert.equal((await worker.fetch(get(stk), env, {})).status, 502);
});

test('dừng ở 70 ảnh mới/ngày', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const AI = mockAI();
  const env = { ASSETS: assets, AI, IMAGES: mockKV({ ['quota:flux:' + day]: String(LIMITS.dailyNew) }) };
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 429);
  assert.equal(AI.calls.length, 0);
});

test('đếm quota khi tạo ảnh mới', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const env = { ASSETS: assets, AI: mockAI(), IMAGES: mockKV() };
  await worker.fetch(get(stk), env, {});
  await worker.fetch(get('/api/img/sticker?type=tree'), env, {});
  assert.equal(env.IMAGES.m.get('quota:flux:' + day), '2');
});

test('rate limit 20 ảnh mới/giờ/IP (cache hit không tính)', async () => {
  const AI = mockAI();
  const env = { ASSETS: assets, AI, IMAGES: mockKV() };
  const types = ['tree', 'flower', 'sun', 'moon', 'cloud', 'star', 'boat', 'coral', 'seaweed', 'bush', 'house', 'school', 'mountain', 'car', 'bus', 'fence', 'planet', 'arrow', 'rain', 'raindrop', 'river'];
  let last;
  for (const t of types) last = await worker.fetch(get('/api/img/sticker?type=' + t, '9.9.9.9'), env, {});
  assert.equal(AI.calls.length, 20);
  assert.equal(last.status, 429);
  assert.equal((await last.json()).code, 'rate');
  // IP khác vẫn được
  assert.equal((await worker.fetch(get('/api/img/sticker?type=river', '8.8.8.8'), env, {})).status, 200);
  // cache hit không bị chặn
  assert.equal((await worker.fetch(get('/api/img/sticker?type=tree', '9.9.9.9'), env, {})).status, 200);
});

test('thiếu KV hoặc AI -> 503, không crash', async () => {
  assert.equal((await worker.fetch(get(stk), { ASSETS: assets, AI: mockAI() }, {})).status, 503);
  assert.equal((await worker.fetch(get(stk), { ASSETS: assets, IMAGES: mockKV() }, {})).status, 503);
});

test('/api/plan vẫn hoạt động', async () => {
  const r = await worker.fetch(new Request('https://x.test/api/plan', { method: 'POST', body: JSON.stringify({ text: 'Hệ mặt trời' }) }), { ASSETS: assets }, {});
  assert.equal(r.status, 200);
});
