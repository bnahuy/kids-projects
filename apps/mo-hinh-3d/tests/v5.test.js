import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { _resetRefCache } from '../src/images.js';
import { sheetPrompt, previewPrompt, stickerPrompt, stickerPromptGemini } from '../src/prompts.js';
import { galleryId, GALLERY_PREFIX } from '../src/gallery.js';
import { lazyOnVisible } from '../public/js/lazy.js';
import { usageView, vnResetTime, mergeQuota } from '../public/js/usage.js';
import { findGalleryMatch } from '../public/js/gallery.js';

const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const plan = { title: 'An toàn giao thông', ground: 'grass', sky: 'day', items: [{ type: 'house' }, { type: 'tree', count: 2 }, { type: 'person', label: 'Mẹ', variant: 'adult' }, { type: 'custom', label: 'Xe lu' }] };
const b64 = Buffer.from(JSON.stringify(plan)).toString('base64url');
const day = new Date().toISOString().slice(0, 10);

function kvMock(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    async get(k) { const v = m.get(k); return v && v.value !== undefined ? v.value : v ?? null; },
    async getWithMetadata(k) { const v = m.get(k); return v && v.value && v.metadata ? v : { value: null, metadata: null }; },
    async put(k, value, opts = {}) {
      const v = typeof value === 'string' ? value : value instanceof Uint8Array ? value.buffer : value;
      m.set(k, opts.metadata ? { value: v, metadata: opts.metadata } : String(value));
    },
    async list({ prefix }) {
      const keys = [...m.entries()].filter(([k]) => k.startsWith(prefix)).map(([name, v]) => ({ name, metadata: v.metadata }));
      return { keys, list_complete: true };
    },
  };
}
const env = (extra = {}) => ({ ASSETS: { fetch: async () => new Response(new Uint8Array([0xff, 0xd8])) }, IMAGES: kvMock(), CF_ACCOUNT_ID: 'a', AI_GATEWAY_ID: 'g', GEMINI_API_KEY: 'test-fake-key-123', ...extra });
const get = (p) => new Request('https://x.test' + p, { headers: { 'cf-connecting-ip': '1.1.1.1' } });
const okGemini = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG_B64 } }] } }] }), { status: 200 });
function stubFetch(t) {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => okGemini();
  t.after(() => { globalThis.fetch = orig; });
}

test('/api/usage: đọc quota từ KV, cache 30s, không cần session', async () => {
  const e = env({ GEMINI_DAILY_CAP: '16' });
  await e.IMAGES.put(`quota:gemini:${day}`, '11');
  const r = await worker.fetch(get('/api/usage'), e, {});
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /max-age=30/);
  const j = await r.json();
  assert.equal(j.day, day);
  assert.deepEqual(j.gemini, { used: 11, cap: 16 });
  assert.deepEqual(j.flux, { used: 0, cap: 0 });
  assert.match(j.resetAt, /T00:00:00\.000Z$/);
  assert.ok(new Date(j.resetAt) > new Date());
});

test('usageView/vnResetTime: màu theo ngưỡng, giờ VN 7:00', () => {
  const base = { resetAt: '2026-12-14T00:00:00.000Z', flux: { used: 0, cap: 0 } };
  assert.equal(vnResetTime(base.resetAt), '7:00');
  const v = usageView({ ...base, gemini: { used: 11, cap: 16 } });
  assert.equal(v.level, 'ok');
  assert.equal(usageView({ ...base, gemini: { used: 12, cap: 16 } }).level, 'warn');
  assert.equal(v.text, '🎨 Hôm nay: 11/16 hình AI · làm mới lúc 7:00');
  assert.equal(usageView({ ...base, gemini: { used: 5, cap: 16 } }).level, 'ok');
  const full = usageView({ ...base, gemini: { used: 16, cap: 16 } });
  assert.equal(full.level, 'full');
  assert.match(full.text, /Hết lượt hôm nay, dùng mẫu có sẵn nhé/);
  assert.equal(usageView({ ...base, gemini: { used: 0, cap: 0 } }), null);
  assert.equal(mergeQuota({ ...base, gemini: { used: 1, cap: 16 } }, 'gemini', 2, 16).gemini.used, 2);
});

test('ảnh mới về có header x-quota-used; ghi gallery khi lưu preview, cập nhật has khi thêm sheet', async (t) => {
  stubFetch(t);
  _resetRefCache();
  const e = env({ GEMINI_DAILY_CAP: '16' });
  const r = await worker.fetch(get(`/api/img/preview?level=easy&plan=${b64}`), e, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-quota-used'), '1');
  assert.equal(r.headers.get('x-quota-cap'), '16');
  const id = await galleryId(plan);
  const rec = e.IMAGES.m.get(GALLERY_PREFIX + id);
  const val = JSON.parse(rec.value);
  assert.equal(val.title, 'An toàn giao thông');
  assert.equal(val.has.previewEasy, true);
  assert.equal(val.has.sheetEasy1, false);
  assert.equal(rec.metadata.title, 'An toàn giao thông');
  assert.ok(rec.metadata.createdAt);
  await worker.fetch(get(`/api/img/sheet?level=easy&page=1&plan=${b64}`), e, {});
  const v2 = JSON.parse(e.IMAGES.m.get(GALLERY_PREFIX + id).value);
  assert.equal(v2.has.sheetEasy1, true);
  assert.equal(v2.has.previewEasy, true);
  assert.equal(v2.createdAt, val.createdAt);
});

test('/api/gallery: list mới nhất trước, tối đa 60; /api/gallery/<id> trả plan; id sai 404; thumbnail ?id=', async (t) => {
  const e = env();
  for (let i = 0; i < 65; i++) {
    const id = i.toString(16).padStart(32, '0');
    const createdAt = new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
    await e.IMAGES.put(GALLERY_PREFIX + id, JSON.stringify({ title: 'T' + i, plan: { ...plan, title: 'T' + i }, createdAt, has: { previewEasy: true } }), { metadata: { title: 'T' + i, createdAt, has: { previewEasy: true } } });
  }
  const r = await worker.fetch(get('/api/gallery'), e, {});
  assert.match(r.headers.get('cache-control'), /max-age=60/);
  const list = await r.json();
  assert.equal(list.length, 60);
  assert.equal(list[0].title, 'T64');
  assert.equal(list[0].id, (64).toString(16).padStart(32, '0'));
  assert.equal(list[0].has.previewEasy, true);
  const one = await (await worker.fetch(get('/api/gallery/' + list[1].id), e, {})).json();
  assert.equal(one.plan.title, 'T63');
  assert.equal(one.plan.items.length, plan.items.length);
  assert.equal((await worker.fetch(get('/api/gallery/zzz'), e, {})).status, 404);
  assert.equal((await worker.fetch(get('/api/gallery/' + 'f'.repeat(32)), e, {})).status, 404);
  // thumbnail: ?id= dùng plan của gallery, ảnh đã cache thì trả luôn (không cần session)
  t.mock.method(console, 'warn', () => {});
  assert.equal((await worker.fetch(get('/api/img/preview?level=easy&id=nope'), e, {})).status, 400);
});

test('độ dài prompt đạt mục tiêu V5', () => {
  for (const [lv, pg] of [['easy', 1], ['hard', 1], ['hard', 2]]) assert.ok(sheetPrompt(plan, lv, pg).length <= 900, `sheet ${lv}${pg}: ${sheetPrompt(plan, lv, pg).length}`);
  for (const lv of ['easy', 'hard']) assert.ok(previewPrompt(plan, lv).length <= 350);
  assert.ok(stickerPrompt('person', 'Mẹ', 'adult').length <= 250);
  assert.ok(stickerPromptGemini('person', 'Mẹ', 'adult').length <= 250);
  assert.ok(stickerPromptGemini('animal', 'Mèo', 'cat').length <= 250);
});

test('sheetPrompt V5: biển tên đúng 1 lần, đế xanh cỏ có đường nâu, mọi chi tiết đứng có "Gấp đế"', () => {
  const easy = sheetPrompt(plan, 'easy', 1);
  assert.match(easy, /exactly once/);
  assert.match(easy, /grass green with a brown path/);
  assert.match(easy, /Every standing detail incl\. houses/);
  assert.match(easy, /Gấp đế/);
  assert.equal((easy.match(/Lớp: \.\.\.\.\.\./g) || []).length, 1);
  assert.match(sheetPrompt({ ...plan, ground: 'sea' }, 'easy'), /sea blue/);
  assert.match(sheetPrompt(plan, 'hard', 1), /grass green/);
  assert.doesNotMatch(sheetPrompt(plan, 'easy'), /Môn/);
});

test('sheet chỉ gửi 1 ảnh tham chiếu (teacher-sheet-ref-sm.jpg)', async (t) => {
  _resetRefCache();
  const bodies = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => { bodies.push(JSON.parse(init.body)); return okGemini(); };
  t.after(() => { globalThis.fetch = orig; });
  const paths = [];
  const e = env();
  e.ASSETS = { fetch: async (req) => { paths.push(new URL(req.url).pathname); return new Response(new Uint8Array([0xff, 0xd8])); } };
  const r = await worker.fetch(get(`/api/img/sheet?level=easy&page=1&plan=${b64}`), e, {});
  assert.equal(r.status, 200);
  assert.deepEqual(paths, ['/assets/teacher-sheet-ref-sm.jpg']);
  assert.equal(bodies[0].contents[0].parts.length, 2);
  assert.ok([...e.IMAGES.m.keys()].some((k) => k.startsWith('sheet:v2:')));
});

test('lazyOnVisible: không gọi load khi chưa hiện; gọi đúng 1 lần khi hiện; không IO thì gọi ngay', () => {
  let cb; const observed = [];
  class FakeIO { constructor(f) { cb = f; } observe(el) { observed.push(el); } unobserve() {} disconnect() {} }
  const a = { id: 'a' }; const b = { id: 'b' };
  const loaded = [];
  lazyOnVisible([a, b], (el) => loaded.push(el.id), { IO: FakeIO });
  assert.deepEqual(observed, [a, b]);
  assert.deepEqual(loaded, []);
  cb([{ target: a, isIntersecting: false }]);
  assert.deepEqual(loaded, []);
  cb([{ target: a, isIntersecting: true }]);
  cb([{ target: a, isIntersecting: true }]);
  assert.deepEqual(loaded, ['a']);
  const now = [];
  lazyOnVisible([a, b], (el) => now.push(el.id), { IO: null });
  assert.deepEqual(now, ['a', 'b']);
});

test('findGalleryMatch: cleanTitle + không dấu + chữ thường', () => {
  const list = [{ id: '1', title: 'Ngôi nhà thân yêu' }, { id: '2', title: 'An toàn giao thông' }];
  assert.equal(findGalleryMatch('an toan giao thong nha', list)?.id, '2');
  assert.equal(findGalleryMatch('NGÔI NHÀ THÂN YÊU', list)?.id, '1');
  assert.equal(findGalleryMatch('con mèo', list), null);
  assert.equal(findGalleryMatch('', list), null);
});
