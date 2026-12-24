import { MAX_TEXT, normalizeText, sha256, generateLesson, isQuotaError } from './lesson.js';
import { gateAi, handleSession, handleConfig } from './session.js';
import { ipHash } from './session.js';
import { versionResponse } from './version.js';

const CACHE_TTL = 90 * 86400;
const RATE_LIMIT = 10; // bài mới / giờ / IP
const MAX_OCR_BYTES = 1.5 * 1024 * 1024;

export const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });

/** Ngày theo giờ Việt Nam (UTC+7) yyyy-mm-dd. */
export const vnDate = (now = Date.now()) => new Date(now + 7 * 3600e3).toISOString().slice(0, 10);

const cap = (env) => Math.max(1, Number.parseInt(env.DAILY_CAP, 10) || 120);
const ocrCap = (env) => Math.max(1, Number.parseInt(env.OCR_DAILY_CAP, 10) || 120);

async function getCount(kv, key) {
  const v = await kv.get(key);
  return Number.parseInt(v ?? '0', 10) || 0;
}

export async function handleUsage(env, now = Date.now()) {
  const used = env.CACHE ? await getCount(env.CACHE, `quota:${vnDate(now)}`) : 0;
  return json({ used, cap: cap(env) });
}

/** Rate limit theo IP/giờ. Trả true nếu vẫn được phép (và ghi nhận 1 lượt). */
export async function rateLimitOk(request, env, now = Date.now()) {
  if (!env.CACHE) return true;
  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  const key = `rl:${await ipHash(ip, env.TURNSTILE_SECRET || 'htb')}:${Math.floor(now / 3600e3)}`;
  const n = await getCount(env.CACHE, key);
  if (n >= RATE_LIMIT) return false;
  await env.CACHE.put(key, String(n + 1), { expirationTtl: 3700 });
  return true;
}

const tooMany = (msg) => json({ error: 'rate_limited', message: msg }, 429, { 'retry-after': '600' });

export async function handleLesson(request, env, now = Date.now()) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_json', message: 'Dữ liệu không hợp lệ' }, 400);
  }
  const text = normalizeText(body?.text);
  if (text.length < 20) return json({ error: 'too_short', message: 'Bài hơi ngắn, con nhập thêm nhé' }, 400);
  if (text.length > MAX_TEXT) return json({ error: 'too_long', message: `Bài dài quá ${MAX_TEXT} chữ, con chia làm nhiều phần nhé` }, 413);

  const key = `lesson:${await sha256(text.toLowerCase())}`;
  if (env.CACHE) {
    const hit = await env.CACHE.get(key, 'json');
    if (hit) return json({ lesson: hit, cached: true }, 200, { 'x-cache': 'HIT' });
  }
  if (!env.AI) return json({ error: 'no_ai', message: 'Chưa cấu hình AI' }, 503);

  const gate = await gateAi(request, env);
  if (gate.res) return gate.res;
  if (!(await rateLimitOk(request, env, now))) return tooMany('Con tạo nhiều bài quá rồi, nghỉ chút rồi quay lại nhé (tối đa 10 bài/giờ).');

  const qkey = `quota:${vnDate(now)}`;
  if (env.CACHE && (await getCount(env.CACHE, qkey)) >= cap(env)) {
    return tooMany('Hôm nay web đã tạo đủ số bài miễn phí rồi. Mai con quay lại nhé!');
  }
  let lesson;
  try {
    lesson = await generateLesson(env, text);
  } catch (e) {
    if (isQuotaError(e)) return tooMany('Hôm nay web đã hết lượt AI miễn phí. Mai con quay lại nhé!');
    return json({ error: 'ai_failed', message: 'Cô AI chưa đọc được bài này, con thử lại nhé' }, 502);
  }
  if (env.CACHE) {
    await env.CACHE.put(key, JSON.stringify(lesson), { expirationTtl: CACHE_TTL });
    await env.CACHE.put(qkey, String((await getCount(env.CACHE, qkey)) + 1), { expirationTtl: 2 * 86400 });
  }
  return json({ lesson });
}

export async function handleOcr(request, env, now = Date.now()) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_json', message: 'Dữ liệu không hợp lệ' }, 400);
  }
  const image = String(body?.image ?? '');
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image)) return json({ error: 'bad_image', message: 'Ảnh không hợp lệ' }, 400);
  if (image.length * 0.75 > MAX_OCR_BYTES) return json({ error: 'too_big', message: 'Ảnh lớn quá (tối đa 1,5MB)' }, 413);
  if (!env.AI) return json({ error: 'no_ai', message: 'Chưa cấu hình AI' }, 503);
  const gate = await gateAi(request, env);
  if (gate.res) return gate.res;
  if (!(await rateLimitOk(request, env, now))) return tooMany('Con đọc ảnh nhiều quá rồi, nghỉ chút nhé.');
  // Trần lượt đọc ảnh mỗi ngày cho cả web, để không dùng hết Workers AI miễn phí của cả tài khoản.
  const okey = `ocrquota:${vnDate(now)}`;
  if (env.CACHE) {
    const used = await getCount(env.CACHE, okey);
    if (used >= ocrCap(env)) return tooMany('Hôm nay web đã đọc đủ số ảnh miễn phí rồi. Mai con quay lại nhé!');
    await env.CACHE.put(okey, String(used + 1), { expirationTtl: 2 * 86400 });
  }
  try {
    const res = await env.AI.run(env.VISION_MODEL, {
      messages: [{ role: 'user', content: [
        { type: 'text', text: 'Chép lại CHÍNH XÁC toàn bộ chữ tiếng Việt trong ảnh (có dấu), giữ xuống dòng. Chỉ trả về văn bản, không giải thích.' },
        { type: 'image_url', image_url: { url: image } },
      ] }],
      max_tokens: 1500,
      temperature: 0,
    });
    const out = res?.choices?.[0]?.message?.content ?? res?.response ?? '';
    return json({ text: String(out).trim().slice(0, 6000) });
  } catch (e) {
    if (isQuotaError(e)) return tooMany('Hôm nay web đã hết lượt AI miễn phí. Mai con quay lại nhé!');
    return json({ error: 'ocr_failed', message: 'AI chưa đọc được ảnh này' }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if ((p === '/__version' || p === '/__v.js') && request.method === 'GET') return versionResponse(env, p);
    if (p === '/api/lesson') return request.method === 'POST' ? handleLesson(request, env) : json({ error: 'Dùng POST' }, 405, { allow: 'POST' });
    if (p === '/api/ocr') return request.method === 'POST' ? handleOcr(request, env) : json({ error: 'Dùng POST' }, 405, { allow: 'POST' });
    if (p === '/api/session') return handleSession(request, env);
    if (p === '/api/usage') return handleUsage(env);
    if (p === '/api/config') return handleConfig(env);
    if (p.startsWith('/api/')) return json({ error: 'Không tìm thấy' }, 404);
    return env.ASSETS.fetch(request);
  },
};
