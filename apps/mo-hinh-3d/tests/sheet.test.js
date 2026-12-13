import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { _resetRefCache } from '../src/images.js';
import { sheetPrompt, sheetKey, sheetPieces } from '../src/prompts.js';
import { buildBody, runGemini } from '../src/providers/gemini.js';
import { signSession, COOKIE } from '../src/session.js';
import { cleanTitle, sanitizePlan, planFromText } from '../public/js/planner.js';

const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const KEY = 'test-fake-gemini-key-do-not-use-123';
const plan = { title: 'An toàn giao thông', ground: 'road', sky: 'day', items: [{ type: 'house' }, { type: 'tree', count: 2 }, { type: 'person', label: 'Mẹ', variant: 'adult' }, { type: 'custom', label: 'Xe lu' }] };
const b64 = Buffer.from(JSON.stringify(plan)).toString('base64url');

function mockKV(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    async get(k) { const v = m.get(k); return v && v.value !== undefined ? v.value : v ?? null; },
    async getWithMetadata(k) { const v = m.get(k); return v && v.value ? v : { value: null, metadata: null }; },
    async put(k, value, opts = {}) { m.set(k, opts.metadata ? { value: value instanceof Uint8Array ? value.buffer : value, metadata: opts.metadata } : String(value)); },
  };
}
const assetBytes = new Uint8Array([0xff, 0xd8, 1, 2, 3]);
const env = (extra = {}) => ({
  ASSETS: { fetch: async () => new Response(assetBytes) }, IMAGES: mockKV(),
  CF_ACCOUNT_ID: 'acc', AI_GATEWAY_ID: 'gw', GEMINI_SHEET_MODEL: 'sheet-model', GEMINI_API_KEY: KEY, ...extra,
});
const get = (path) => new Request('https://x.test' + path, { headers: { 'cf-connecting-ip': '1.1.1.1' } });
const okGemini = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG_B64 } }] } }] }), { status: 200 });
function stubFetch(t, impl) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return impl(String(url), init, calls.length); };
  t.after(() => { globalThis.fetch = orig; });
  return calls;
}
const path = (extra = '', level = 'hard', page = 1) => `/api/img/sheet?plan=${b64}&level=${level}&page=${page}${extra}`;

test('sheetPrompt: có tiêu đề, phụ đề, nhãn đánh số; easy khác hard; hard 2 trang khác nhau', () => {
  const easy = sheetPrompt(plan, 'easy', 1);
  assert.match(easy, /"MẪU CẮT DÁN MÔ HÌNH 3D: AN TOÀN GIAO THÔNG"/);
  assert.match(easy, /Cắt theo nét liền —, Gấp theo nét đứt - - -, Bôi keo dán/);
  assert.match(easy, /"1\. ĐẾ MÔ HÌNH"/);
  assert.match(easy, /"\d+\. XE LU"/);
  assert.match(easy, /"\d+\. BIỂN TÊN"/);
  assert.match(easy, /Gấp đế/);
  assert.match(easy, /Ký hiệu/);
  assert.match(easy, /Lớp: \.\.\.\.\.\./);
  assert.match(easy, /correct diacritics/);
  assert.match(easy, /first reference image/);
  assert.match(easy, /never leave an empty frame/);
  const h1 = sheetPrompt(plan, 'hard', 1);
  const h2 = sheetPrompt(plan, 'hard', 2);
  assert.notEqual(h1, easy);
  assert.notEqual(h1, h2);
  assert.match(h1, /Dán keo/);
  assert.match(h1, /THÂN NHÀ/);
  assert.match(h1, /MÁI NHÀ/);
  assert.doesNotMatch(h1, /BIỂN TÊN"/);
  assert.match(h2, /BIỂN TÊN/);
  assert.match(h2, /XE LU/);
  assert.doesNotMatch(h2, /"\d+\. THÂN NHÀ"/);
  assert.deepEqual(sheetPieces(plan, 'hard', 1).slice(0, 2), ['1. ĐẾ MÔ HÌNH', '2. PHÔNG NỀN']);
});

test('sheetKey: theo title/level/page', async () => {
  const k = await sheetKey(plan, 'hard', 2);
  assert.match(k, /^sheet:v1:gemini:[0-9a-f]{40}:hard:2$/);
  assert.notEqual(k, await sheetKey({ ...plan, title: 'Khác' }, 'hard', 2));
  assert.notEqual(k, await sheetKey(plan, 'easy', 1));
});

test('cleanTitle: sửa lỗi gõ, bỏ từ thừa, dùng preset', () => {
  assert.equal(cleanTitle('An toàn giao thôngg ko'), 'An toàn giao thông');
  assert.equal(cleanTitle('vẻ đẹp trong cuộc sống nha'), 'Vẻ đẹp trong cuộc sống');
  assert.equal(cleanTitle('giao thông'), 'An toàn giao thông');
  assert.equal(cleanTitle('Em đi học'), 'Em đi học');
  assert.equal(cleanTitle('ko'), 'Ko');
  assert.equal(cleanTitle(cleanTitle('Ngôi nhà mơ ướcc hok')), 'Ngôi nhà mơ ước');
  assert.equal(sanitizePlan({ title: 'Con mèo hok', items: [{ type: 'animal' }] }).title, 'Con mèo');
  assert.equal(planFromText('An toàn giao thôngg ko').title, 'An toàn giao thông');
});

test('buildBody: nhiều ảnh tham chiếu + imageConfig.aspectRatio; không có thì bỏ imageConfig', () => {
  const refs = [{ mime: 'image/jpeg', data: 'AA' }, { mime: 'image/jpeg', data: 'BB' }];
  const b = buildBody('p', refs, { aspectRatio: '2:3' });
  assert.equal(b.contents[0].parts.length, 3);
  assert.deepEqual(b.generationConfig, { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '2:3' } });
  assert.equal(buildBody('p', refs[0]).contents[0].parts.length, 2);
  assert.equal(buildBody('p', null).generationConfig.imageConfig, undefined);
});

test('runGemini: API từ chối imageConfig (400) -> thử lại không có imageConfig', async () => {
  const bodies = [];
  const f = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return bodies.length === 1 ? new Response(JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'Unknown name imageConfig' } }), { status: 400 }) : okGemini();
  };
  const out = await runGemini({ GEMINI_API_KEY: KEY }, 'p', null, f, { aspectRatio: '2:3' });
  assert.equal(out.ct, 'image/png');
  assert.ok(bodies[0].generationConfig.imageConfig);
  assert.equal(bodies[1].generationConfig.imageConfig, undefined);
});

test('route sheet: model sheet, 2 ảnh ref, aspectRatio, lưu cache, lần 2 HIT', async (t) => {
  _resetRefCache();
  const calls = stubFetch(t, () => okGemini());
  const e = env();
  const r1 = await worker.fetch(get(path()), e, {});
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get('x-provider'), 'gemini');
  assert.equal(r1.headers.get('x-cache'), 'MISS');
  assert.equal(r1.headers.get('cache-control'), 'no-cache');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /models\/sheet-model:generateContent/);
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.contents[0].parts.length, 3);
  assert.match(body.contents[0].parts[0].text, /MẪU CẮT DÁN MÔ HÌNH 3D: AN TOÀN GIAO THÔNG/);
  assert.equal(body.generationConfig.imageConfig.aspectRatio, '2:3');
  assert.ok([...e.IMAGES.m.keys()].some((k) => /^sheet:v1:gemini:[0-9a-f]{40}:hard:1$/.test(k)));
  assert.equal(e.IMAGES.m.get('quota:gemini:' + new Date().toISOString().slice(0, 10)), '1');
  const r2 = await worker.fetch(get(path()), e, {});
  assert.equal(r2.headers.get('x-cache'), 'HIT');
  assert.equal(calls.length, 1);
});

test('route sheet: regen bỏ qua cache, ghi đè, tính quota', async (t) => {
  _resetRefCache();
  const calls = stubFetch(t, () => okGemini());
  const e = env();
  await worker.fetch(get(path('', 'easy', 1)), e, {});
  const r = await worker.fetch(get(path('&regen=1', 'easy', 1)), e, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-cache'), 'MISS');
  assert.equal(calls.length, 2);
  assert.equal(e.IMAGES.m.get('quota:gemini:' + new Date().toISOString().slice(0, 10)), '2');
});

test('route sheet: không có Gemini -> 429 no-gemini; hết cap -> 429; không gọi FLUX', async (t) => {
  const calls = stubFetch(t, () => { throw new Error('không được gọi'); });
  const ai = { run: async () => { throw new Error('không được gọi FLUX'); } };
  const r1 = await worker.fetch(get(path()), env({ GEMINI_API_KEY: undefined, AI: ai }), {});
  assert.equal(r1.status, 429);
  assert.equal((await r1.json()).code, 'no-gemini');
  const day = new Date().toISOString().slice(0, 10);
  const e = env({ GEMINI_DAILY_CAP: '16', AI: ai });
  e.IMAGES.m.set('quota:gemini:' + day, '16');
  const r2 = await worker.fetch(get(path()), e, {});
  assert.equal(r2.status, 429);
  assert.equal((await r2.json()).code, 'daily-cap');
  assert.equal(calls.length, 0);
});

test('route sheet: ảnh đã cache vẫn phục vụ khi hết cap; tham số sai -> 400; page 2 easy -> 400', async (t) => {
  stubFetch(t, () => { throw new Error('không được gọi'); });
  const e = env();
  const day = new Date().toISOString().slice(0, 10);
  e.IMAGES.m.set('quota:gemini:' + day, '99');
  e.IMAGES.m.set(await sheetKey(plan, 'hard', 1), { value: new Uint8Array([0x89, 0x50]).buffer, metadata: { ct: 'image/png' } });
  assert.equal((await worker.fetch(get(path()), e, {})).status, 200);
  assert.equal((await worker.fetch(get(path('', 'easy', 2)), e, {})).status, 400);
  assert.equal((await worker.fetch(get('/api/img/sheet?level=hard&plan=zzz'), e, {})).status, 400);
  assert.equal((await worker.fetch(get('/api/img/sheet?plan=' + b64), e, {})).status, 400);
});

test('route sheet: lỗi Gemini -> 502 (không FLUX); 429 -> nhớ hết hạn mức; key không lộ', async (t) => {
  const ai = { run: async () => { throw new Error('không được gọi FLUX'); } };
  stubFetch(t, () => new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'quota ' + KEY } }), { status: 429 }));
  const e = env({ AI: ai });
  const r = await worker.fetch(get(path()), e, {});
  assert.equal(r.status, 429);
  assert.ok(!(await r.text()).includes(KEY));
  assert.ok(e.IMAGES.m.has('exhausted:gemini:' + new Date().toISOString().slice(0, 10)));
  const e2 = env({ AI: ai });
  globalThis.fetch = async () => new Response('{}', { status: 200 });
  const r2 = await worker.fetch(get(path()), e2, {});
  assert.equal(r2.status, 502);
});

test('route sheet: cần phiên Turnstile khi phải tạo mới; cookie hợp lệ -> vẽ; ghi vào cap phiên', async (t) => {
  const calls = stubFetch(t, () => okGemini());
  const e = env({ TURNSTILE_SECRET: 'ts' });
  const h = { cookie: '', origin: 'https://x.test' };
  const req = (cookie) => new Request('https://x.test' + path(), { headers: { 'cf-connecting-ip': '1.1.1.1', origin: h.origin, ...(cookie ? { cookie } : {}) } });
  assert.equal((await worker.fetch(req(), e, {})).status, 401);
  assert.equal(calls.length, 0);
  const good = await signSession('ts', '1.1.1.1');
  assert.equal((await worker.fetch(req(`${COOKIE}=${good}`), e, {})).status, 200);
  assert.equal(calls.length, 1);
  assert.ok([...e.IMAGES.m.keys()].some((k) => k.startsWith('sess:')));
});
