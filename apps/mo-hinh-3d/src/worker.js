// Cloudflare Worker: phục vụ static assets + POST /api/plan (Workers AI, có cache và fallback).
import { handleImage } from './images.js';
import { handleUsage, handleGallery } from './gallery.js';
import { handleSession, handleConfig, gateAi } from './session.js';
import { sanitizePlan, planFromText, normalize, MAX_INPUT, TYPES, GROUNDS, SKIES } from '../public/js/planner.js';

const DEFAULT_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';
const AI_TIMEOUT_MS = 8000;

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });

export function buildMessages(text) {
  const system =
    'Bạn là trợ lý giúp học sinh tiểu học Việt Nam lập kế hoạch mô hình 3D bằng giấy. ' +
    'Chỉ trả về MỘT đối tượng JSON hợp lệ, không giải thích, theo đúng schema:\n' +
    '{"title":string,"style":"board"|"diorama","ground":"' + GROUNDS.join('|') + '","sky":"' + SKIES.join('|') + '",' +
    '"items":[{"type":string,"label":string?,"color":"#rrggbb"?,"variant":string?,"count":number?}],"captions":[string]?}\n' +
    'Giá trị "type" chỉ được là một trong: ' + TYPES.filter((t) => t !== 'sign').join(', ') + '. ' +
    'Nếu vật thể không có trong danh sách thì dùng "custom" và ghi tên tiếng Việt vào "label". ' +
    'person.variant là "adult" hoặc "child"; animal.variant là cat, dog, bird, fish hoặc chicken. ' +
    'Chọn 4 đến 9 items, count tối đa 3. title và label bằng tiếng Việt có dấu, ngắn gọn. title phải là tiêu đề sạch: sửa lỗi gõ, bỏ từ thừa như "ko", "k", "hok", "nha", "đi", bỏ ký tự lặp cuối từ ("thôngg" thành "thông"). Không thêm "sign".';
  return [
    { role: 'system', content: system },
    { role: 'user', content: `Chủ đề bài làm của bé: "${text}"` },
  ];
}

function extractJson(res) {
  if (res == null) return null;
  let r = res.response ?? res.result?.response ?? res;
  if (typeof r === 'object') return r;
  if (typeof r !== 'string') return null;
  const a = r.indexOf('{');
  const b = r.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(r.slice(a, b + 1));
  } catch {
    return null;
  }
}

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const PLAN_LIMITS = { perIpHour: 30, daily: 300 };
async function planQuotaOk(request, env, now = Date.now()) {
  const kv = env.IMAGES;
  const read = async (k) => Number.parseInt((await kv.get(k)) || '0', 10) || 0;
  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  const day = new Date(now + 7 * 3600e3).toISOString().slice(0, 10);
  const ipKey = `rlplan:${await sha256(ip)}:${Math.floor(now / 3600e3)}`;
  const dayKey = `quota:plan:${day}`;
  const [ipUsed, dayUsed] = await Promise.all([read(ipKey), read(dayKey)]);
  const dayCap = Math.max(1, Number.parseInt(env.PLAN_DAILY_CAP, 10) || PLAN_LIMITS.daily);
  if (ipUsed >= PLAN_LIMITS.perIpHour || dayUsed >= dayCap) return false;
  await Promise.all([
    kv.put(ipKey, String(ipUsed + 1), { expirationTtl: 3700 }),
    kv.put(dayKey, String(dayUsed + 1), { expirationTtl: 2 * 86400 }),
  ]);
  return true;
}

async function askAI(env, text) {
  if (!env.AI) throw new Error('no AI binding');
  const model = env.AI_MODEL || DEFAULT_MODEL;
  let timer;
  const timeout = new Promise((_, rej) => (timer = setTimeout(() => rej(new Error('timeout')), AI_TIMEOUT_MS)));
  try {
    const res = await Promise.race([env.AI.run(model, { messages: buildMessages(text), max_tokens: 700, temperature: 0.3 }), timeout]);
    const plan = sanitizePlan(extractJson(res));
    if (!plan) throw new Error('invalid plan');
    return { ...plan, source: 'ai' };
  } finally {
    clearTimeout(timer);
  }
}

export async function handlePlan(request, env, ctx) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'JSON không hợp lệ' }, 400);
  }
  const text = String(body?.text ?? '').trim().slice(0, MAX_INPUT);
  if (!text) return json({ error: 'Con hãy nhập mô tả nhé' }, 400);

  const cacheOk = typeof caches !== 'undefined' && caches.default;
  let cacheKey;
  if (cacheOk) {
    cacheKey = new Request('https://mo-hinh-3d.cache/plan/' + (await sha256(normalize(text))));
    const hit = await caches.default.match(cacheKey);
    if (hit) return json(await hit.json(), 200, { 'x-cache': 'HIT' });
  }
  if (env.AI) {
    const gate = await gateAi(request, env);
    if (gate.res) return gate.res;
    // Giới hạn gọi AI: theo IP mỗi giờ và trần cả web mỗi ngày. Hết lượt thì dùng bản lập theo từ khóa (không tốn AI).
    if (env.IMAGES && !(await planQuotaOk(request, env))) {
      return json({ plan: { ...planFromText(text), source: 'keyword', note: 'quota' } });
    }
  }
  let plan;
  try {
    plan = await askAI(env, text);
  } catch (e) {
    plan = { ...planFromText(text), source: 'keyword', note: String(e?.message || e).slice(0, 80) };
    return json({ plan });
  }
  const payload = { plan };
  if (cacheOk) {
    const res = new Response(JSON.stringify(payload), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } });
    const p = caches.default.put(cacheKey, res);
    if (ctx?.waitUntil) ctx.waitUntil(p);
    else await p;
  }
  return json(payload);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/plan') {
      if (request.method !== 'POST') return json({ error: 'Dùng POST' }, 405, { allow: 'POST' });
      return handlePlan(request, env, ctx);
    }
    if (url.pathname === '/api/session') return handleSession(request, env);
    if (url.pathname === '/api/usage') return handleUsage(env);
    if (url.pathname === '/api/gallery' || url.pathname.startsWith('/api/gallery/')) return handleGallery(request, env, url.pathname);
    if (url.pathname === '/api/config') return handleConfig(env);
    if (url.pathname.startsWith('/api/img/')) return handleImage(request, env, url.pathname);
    if (url.pathname.startsWith('/api/')) return json({ error: 'Không tìm thấy' }, 404);
    return env.ASSETS.fetch(request);
  },
};
