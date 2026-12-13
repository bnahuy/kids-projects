import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { handleLesson, handleUsage, handleOcr, vnDate } from '../src/worker.js';
import { SAMPLE, goodRaw, fakeAI, baseEnv, req, MemKV } from './helpers.js';

const okAI = () => fakeAI(() => ({ response: JSON.stringify(goodRaw()) }));

test('vnDate dùng múi giờ UTC+7', () => {
  assert.equal(vnDate(Date.parse('2026-12-13T18:00:00Z')), '2026-12-14');
  assert.equal(vnDate(Date.parse('2026-12-13T16:59:00Z')), '2026-12-13');
});

test('lesson: tạo mới → cache KV; lần hai không gọi AI và không tốn quota', async () => {
  const env = baseEnv({ AI: okAI(), CACHE: new MemKV() });
  const r1 = await handleLesson(req({ text: SAMPLE }), env);
  assert.equal(r1.status, 200);
  assert.equal((await r1.json()).lesson.title, 'Vòng tuần hoàn của nước');
  const r2 = await handleLesson(req({ text: '  ' + SAMPLE.toUpperCase().toLowerCase() + ' ' }), env);
  const b2 = await r2.json();
  assert.equal(b2.cached, true);
  assert.equal(env.AI.calls.length, 1);
  const u = await (await handleUsage(env)).json();
  assert.deepEqual(u, { used: 1, cap: 3 });
});

test('lesson: vượt DAILY_CAP → 429', async () => {
  const env = baseEnv({ AI: okAI(), CACHE: new MemKV(), DAILY_CAP: '2' });
  for (let i = 0; i < 2; i++) assert.equal((await handleLesson(req({ text: SAMPLE + ' ' + 'bài số ' + i }), env)).status, 200);
  const r = await handleLesson(req({ text: SAMPLE + ' bài số 9' }), env);
  assert.equal(r.status, 429);
});

test('lesson: rate limit 10 bài/giờ/IP → 429', async () => {
  const env = baseEnv({ AI: okAI(), CACHE: new MemKV(), DAILY_CAP: '100' });
  const h = { 'cf-connecting-ip': '1.2.3.4' };
  for (let i = 0; i < 10; i++) assert.equal((await handleLesson(req({ text: SAMPLE + ' số ' + i }, h), env)).status, 200);
  assert.equal((await handleLesson(req({ text: SAMPLE + ' số 11' }, h), env)).status, 429);
  assert.equal((await handleLesson(req({ text: SAMPLE + ' số 12' }, { 'cf-connecting-ip': '5.6.7.8' }), env)).status, 200);
});

test('lesson: lỗi Workers AI 4006 → 429 thân thiện, không tăng quota', async () => {
  const ai = fakeAI(() => { throw new Error('4006: daily free allocation exceeded'); });
  const env = baseEnv({ AI: ai, CACHE: new MemKV() });
  const r = await handleLesson(req({ text: SAMPLE }), env);
  assert.equal(r.status, 429);
  assert.match((await r.json()).message, /hết lượt/);
  assert.equal((await (await handleUsage(env)).json()).used, 0);
});

test('lesson: validate đầu vào (ngắn, dài, JSON hỏng) và lỗi AI khác → 502', async () => {
  const env = baseEnv({ AI: okAI(), CACHE: new MemKV() });
  assert.equal((await handleLesson(req({ text: 'ngắn' }), env)).status, 400);
  assert.equal((await handleLesson(req({ text: 'a '.repeat(2100) }), env)).status, 413);
  assert.equal((await handleLesson(new Request('https://x.test/api/lesson', { method: 'POST', body: '{' }), env)).status, 400);
  const bad = baseEnv({ AI: fakeAI(() => ({ response: 'rác' })), CACHE: new MemKV() });
  assert.equal((await handleLesson(req({ text: SAMPLE }), bad)).status, 502);
});

test('lesson: có TURNSTILE_SECRET mà thiếu cookie phiên → 401; sai Origin → 403', async () => {
  const env = baseEnv({ AI: okAI(), CACHE: new MemKV(), TURNSTILE_SECRET: 's3cret' });
  assert.equal((await handleLesson(req({ text: SAMPLE }, { origin: 'https://evil.test' }), env)).status, 403);
  assert.equal((await handleLesson(req({ text: SAMPLE }, { origin: 'https://x.test' }), env)).status, 401);
});

test('ocr: kiểm tra ảnh, gọi VISION_MODEL', async () => {
  const ai = fakeAI(() => ({ response: ' Xin chào ' }));
  const env = baseEnv({ AI: ai, CACHE: new MemKV() });
  const mk = (image) => new Request('https://x.test/api/ocr', { method: 'POST', body: JSON.stringify({ image }) });
  assert.equal((await handleOcr(mk('hello'), env)).status, 400);
  assert.equal((await handleOcr(mk('data:image/jpeg;base64,' + 'A'.repeat(2.2e6)), env)).status, 413);
  const r = await handleOcr(mk('data:image/jpeg;base64,AAAA'), env);
  assert.equal((await r.json()).text, 'Xin chào');
  assert.equal(ai.calls[0].model, 'vis');
});

test('router: /api/usage, 404 api, còn lại chuyển cho ASSETS', async () => {
  const env = baseEnv({ CACHE: new MemKV(), ASSETS: { fetch: async () => new Response('asset') } });
  assert.deepEqual(await (await worker.fetch(new Request('https://x.test/api/usage'), env)).json(), { used: 0, cap: 3 });
  assert.equal((await worker.fetch(new Request('https://x.test/api/nope'), env)).status, 404);
  assert.equal((await worker.fetch(new Request('https://x.test/api/lesson'), env)).status, 405);
  assert.equal(await (await worker.fetch(new Request('https://x.test/'), env)).text(), 'asset');
});
