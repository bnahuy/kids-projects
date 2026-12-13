import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { LIMITS, _resetRefCache } from '../src/images.js';
import { signSession, COOKIE } from '../src/session.js';

const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const KEY = 'test-fake-gemini-key-do-not-use-123';
const TS = 'turnstile-secret-xyz';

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
  return { calls, async run(model, input) {
    const form = await new Response(input.multipart.body, { headers: { 'content-type': input.multipart.contentType } }).formData();
    calls.push({ model, prompt: form.get('prompt') });
    return impl ? impl() : { image: PNG_B64 };
  } };
}
const refPng = Uint8Array.from(atob(PNG_B64), (c) => c.charCodeAt(0));
const assets = { fetch: async () => new Response(refPng, { headers: { 'content-type': 'image/png' } }) };
const baseEnv = (extra = {}) => ({
  ASSETS: assets, IMAGES: mockKV(), AI: mockAI(),
  CF_ACCOUNT_ID: 'acc', AI_GATEWAY_ID: 'gw', GEMINI_IMAGE_MODEL: 'gem-model', ...extra,
});
const stk = '/api/img/sticker?type=person&label=' + encodeURIComponent('Mẹ') + '&variant=adult';
const get = (path, headers = {}) => new Request('https://x.test' + path, { headers: { 'cf-connecting-ip': '1.1.1.1', ...headers } });
const okGemini = (b64 = PNG_B64) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: b64 } }] } }] }), { status: 200 });

function stubFetch(t, impl) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return impl(String(url), init, calls.length); };
  t.after(() => { globalThis.fetch = orig; });
  return calls;
}

test('chưa có GEMINI_API_KEY -> dùng FLUX (không gọi Gemini)', async (t) => {
  _resetRefCache();
  const calls = stubFetch(t, () => { throw new Error('không được gọi'); });
  const env = baseEnv();
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-provider'), 'flux');
  assert.equal(env.AI.calls.length, 1);
  assert.equal(calls.length, 0);
  assert.ok(env.IMAGES.m.has('stk:v2:flux:person:me:adult'));
});

test('ảnh FLUX cũ khoá v1 vẫn đọc được khi provider=flux', async () => {
  const env = baseEnv();
  env.IMAGES.m.set('stk:v1:person:me:adult', { value: new Uint8Array([0x89, 0x50]).buffer, metadata: { ct: 'image/png' } });
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-cache'), 'HIT');
  assert.equal(env.AI.calls.length, 0);
});

test('Gemini: gọi qua gateway, header key, body đúng, kèm ảnh tham chiếu, cache khoá gemini', async (t) => {
  _resetRefCache();
  const calls = stubFetch(t, () => okGemini());
  const env = baseEnv({ GEMINI_API_KEY: KEY });
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-provider'), 'gemini');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://gateway.ai.cloudflare.com/v1/acc/gw/google-ai-studio/v1beta/models/gem-model:generateContent');
  assert.equal(calls[0].init.headers['x-goog-api-key'], KEY);
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.generationConfig, { responseModalities: ['IMAGE'] });
  assert.match(body.contents[0].parts[0].text, /exactly the same cute style as the reference image/);
  assert.equal(body.contents[0].parts[1].inline_data.mime_type, 'image/png');
  assert.ok(body.contents[0].parts[1].inline_data.data.length > 10);
  assert.ok(env.IMAGES.m.has('stk:v2:gemini:person:me:adult'));
  assert.equal(env.AI.calls.length, 0);
  // lần 2: cache
  const r2 = await worker.fetch(get(stk), env, {});
  assert.equal(r2.headers.get('x-cache'), 'HIT');
  assert.equal(calls.length, 1);
});

test('Gemini chấp nhận inline_data trong phản hồi', async (t) => {
  _resetRefCache();
  stubFetch(t, () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'hi' }, { inline_data: { data: PNG_B64 } }] } }] })));
  const r = await worker.fetch(get(stk), baseEnv({ GEMINI_API_KEY: KEY }), {});
  assert.equal(r.headers.get('x-provider'), 'gemini');
});

test('gateway 5xx -> thử gọi thẳng Google một lần', async (t) => {
  _resetRefCache();
  const calls = stubFetch(t, (url) => (url.includes('gateway.ai') ? new Response('oops', { status: 503 }) : okGemini()));
  const r = await worker.fetch(get(stk), baseEnv({ GEMINI_API_KEY: KEY }), {});
  assert.equal(r.status, 200);
  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gem-model:generateContent$/);
});

test('Gemini 429 -> fallback FLUX, và nhớ hết hạn mức (không gọi Gemini nữa)', async (t) => {
  _resetRefCache();
  const calls = stubFetch(t, () => new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }), { status: 429 }));
  const env = baseEnv({ GEMINI_API_KEY: KEY });
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-provider'), 'flux');
  assert.equal(env.AI.calls.length, 1);
  assert.equal(calls.length, 1, '429 không retry sang direct');
  await worker.fetch(get('/api/img/sticker?type=tree'), env, {});
  assert.equal(calls.length, 1);
  assert.equal(env.AI.calls.length, 2);
});

test('vượt GEMINI_DAILY_CAP -> FLUX; cả hai hết -> 429', async (t) => {
  const calls = stubFetch(t, () => okGemini());
  const day = new Date().toISOString().slice(0, 10);
  const env = baseEnv({ GEMINI_API_KEY: KEY, GEMINI_DAILY_CAP: '1', FLUX_DAILY_CAP: '1' });
  env.IMAGES.m.set('quota:gemini:' + day, '1');
  assert.equal((await worker.fetch(get(stk), env, {})).headers.get('x-provider'), 'flux');
  assert.equal(calls.length, 0);
  const r = await worker.fetch(get('/api/img/sticker?type=tree'), env, {});
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 'daily-cap');
});

test('Gemini trả rác -> fallback FLUX', async (t) => {
  stubFetch(t, () => new Response(JSON.stringify({ candidates: [] })));
  const r = await worker.fetch(get(stk), baseEnv({ GEMINI_API_KEY: KEY }), {});
  assert.equal(r.headers.get('x-provider'), 'flux');
});

test('key không lọt vào response lỗi hay log', async (t) => {
  const logs = [];
  for (const k of ['log', 'warn', 'error', 'info']) t.mock.method(console, k, (...a) => logs.push(a.join(' ')));
  stubFetch(t, () => new Response(JSON.stringify({ error: { message: 'bad key ' + KEY } }), { status: 400 }));
  const env = baseEnv({ GEMINI_API_KEY: KEY, AI: mockAI(() => { throw new Error('boom ' + KEY); }) });
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 502);
  const text = await r.text();
  assert.ok(!text.includes(KEY));
  assert.ok(![...r.headers.values()].some((v) => v.includes(KEY)));
  assert.ok(!logs.join('\n').includes(KEY));
});

// ---- Turnstile / phiên ----
const secured = (extra = {}) => baseEnv({ TURNSTILE_SECRET: TS, ...extra });
const sameOrigin = { origin: 'https://x.test' };

test('không cookie -> 401 need_session; cookie sai -> 401; không gọi AI', async () => {
  const env = secured();
  let r = await worker.fetch(get(stk, sameOrigin), env, {});
  assert.equal(r.status, 401);
  assert.equal((await r.json()).error, 'need_session');
  r = await worker.fetch(get(stk, { ...sameOrigin, cookie: `${COOKIE}=abc.def` }), env, {});
  assert.equal(r.status, 401);
  const good = await signSession(TS, '1.1.1.1');
  r = await worker.fetch(get(stk, { ...sameOrigin, cookie: `${COOKIE}=${good.slice(0, -2)}xx` }), env, {});
  assert.equal(r.status, 401);
  const other = await signSession('khac', '1.1.1.1');
  r = await worker.fetch(get(stk, { ...sameOrigin, cookie: `${COOKIE}=${other}` }), env, {});
  assert.equal(r.status, 401);
  assert.equal(env.AI.calls.length, 0);
});

test('cookie hết hạn hoặc IP khác -> 401', async () => {
  const env = secured();
  const old = await signSession(TS, '1.1.1.1', Date.now() - 3 * 3600 * 1000);
  assert.equal((await worker.fetch(get(stk, { ...sameOrigin, cookie: `${COOKIE}=${old}` }), env, {})).status, 401);
  const fresh = await signSession(TS, '2.2.2.2');
  assert.equal((await worker.fetch(get(stk, { ...sameOrigin, cookie: `${COOKIE}=${fresh}` }), env, {})).status, 401);
});

test('cookie hợp lệ -> tạo ảnh; Origin lạ -> 403', async () => {
  const env = secured();
  const good = await signSession(TS, '1.1.1.1');
  const r = await worker.fetch(get(stk, { ...sameOrigin, cookie: `${COOKIE}=${good}` }), env, {});
  assert.equal(r.status, 200);
  const bad = await worker.fetch(get('/api/img/sticker?type=tree', { origin: 'https://evil.test', cookie: `${COOKIE}=${good}` }), env, {});
  assert.equal(bad.status, 403);
  const viaReferer = await worker.fetch(get('/api/img/sticker?type=tree', { referer: 'https://x.test/?q=a', cookie: `${COOKIE}=${good}` }), env, {});
  assert.equal(viaReferer.status, 200);
});

test('ảnh đã cache phục vụ không cần cookie/Origin', async () => {
  const env = secured();
  env.IMAGES.m.set('stk:v2:flux:person:me:adult', { value: new Uint8Array([0x89, 0x50]).buffer, metadata: { ct: 'image/png' } });
  const r = await worker.fetch(get(stk), env, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-cache'), 'HIT');
});

test('tối đa 12 ảnh mới mỗi phiên', async () => {
  assert.equal(LIMITS.perSession, 12);
  const env = secured();
  const good = await signSession(TS, '1.1.1.1');
  const h = { ...sameOrigin, cookie: `${COOKIE}=${good}` };
  const types = ['tree', 'flower', 'sun', 'moon', 'cloud', 'star', 'boat', 'coral', 'seaweed', 'bush', 'house', 'school', 'mountain'];
  let last;
  for (const ty of types) last = await worker.fetch(get('/api/img/sticker?type=' + ty, h), env, {});
  assert.equal(env.AI.calls.length, 12);
  assert.equal(last.status, 429);
  assert.equal((await last.json()).code, 'session-cap');
});

test('/api/plan: cần phiên khi phải gọi AI, ok khi có cookie', async () => {
  const env = secured({ AI: { run: async () => ({ response: '{"title":"A","style":"board","ground":"grass","sky":"day","items":[{"type":"tree"},{"type":"house"},{"type":"sun"},{"type":"flower"}]}' }) } });
  const mk = (h = {}) => new Request('https://x.test/api/plan', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.1.1.1', ...h }, body: JSON.stringify({ text: 'sân vườn' }) });
  let r = await worker.fetch(mk(sameOrigin), env, {});
  assert.equal(r.status, 401);
  assert.equal((await r.json()).error, 'need_session');
  const good = await signSession(TS, '1.1.1.1');
  r = await worker.fetch(mk({ ...sameOrigin, cookie: `${COOKIE}=${good}` }), env, {});
  assert.equal(r.status, 200);
  assert.equal((await r.json()).plan.source, 'ai');
});

test('/api/session: siteverify ok -> cookie HttpOnly/Secure/SameSite=Strict; sai -> 403', async (t) => {
  let verdict = { success: true };
  const calls = stubFetch(t, () => new Response(JSON.stringify(verdict)));
  const mk = (body) => new Request('https://x.test/api/session', { method: 'POST', headers: { origin: 'https://x.test', 'cf-connecting-ip': '1.1.1.1' }, body: JSON.stringify(body) });
  const env = secured();
  let r = await worker.fetch(mk({ token: 'tok' }), env, {});
  assert.equal(r.status, 200);
  const sc = r.headers.get('set-cookie');
  assert.match(sc, /^mh3d_s=/);
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /Secure/);
  assert.match(sc, /SameSite=Strict/);
  assert.match(sc, /Max-Age=7200/);
  assert.equal(calls[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(calls[0].init.body.get('secret'), TS);
  assert.equal(calls[0].init.body.get('response'), 'tok');
  assert.equal(calls[0].init.body.get('remoteip'), '1.1.1.1');
  assert.ok(!(await r.text()).includes(TS));
  // cookie vừa cấp dùng được
  const cookie = sc.split(';')[0];
  assert.equal((await worker.fetch(get(stk, { ...sameOrigin, cookie }), env, {})).status, 200);
  verdict = { success: false, 'error-codes': ['invalid-input-response'] };
  r = await worker.fetch(mk({ token: 'tok' }), env, {});
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('set-cookie'), null);
  assert.equal((await worker.fetch(mk({}), env, {})).status, 400);
});

test('chưa có TURNSTILE_SECRET (dev) -> bỏ qua kiểm tra; /api/config không lộ sitekey', async () => {
  const env = baseEnv({ TURNSTILE_SITEKEY: '0xABC' });
  assert.equal((await worker.fetch(get(stk), env, {})).status, 200);
  assert.equal((await (await worker.fetch(get('/api/config'), env, {})).json()).turnstileSitekey, '');
  const on = await (await worker.fetch(get('/api/config'), { ...env, TURNSTILE_SECRET: TS }, {})).json();
  assert.equal(on.turnstileSitekey, '0xABC');
});
