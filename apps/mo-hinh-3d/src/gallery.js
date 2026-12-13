// /api/usage + /api/gallery: bộ đếm lượt trong ngày và "Mẫu có sẵn" (chủ đề đã có ảnh AI, xem miễn phí).
import { sanitizePlan } from '../public/js/planner.js';
import { normalizePlan } from './prompts.js';

export const GALLERY_PREFIX = 'gallery:v1:';
export const GALLERY_MAX = 60;
export const HAS_KEYS = ['previewEasy', 'previewHard', 'sheetEasy1', 'sheetHard1', 'sheetHard2'];
const ID_RE = /^[0-9a-f]{32}$/;

const jsonRes = (obj, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
  });

const capOf = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);
const utcDay = (now) => now.toISOString().slice(0, 10);
export const nextResetAt = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function galleryId(plan) {
  return (await sha256Hex(JSON.stringify({ title: String(plan?.title || ''), ...normalizePlan(plan) }))).slice(0, 32);
}

export function whichKey(kind, level, page = 1) {
  if (kind === 'preview') return level === 'hard' ? 'previewHard' : 'previewEasy';
  return level === 'hard' ? (page === 2 ? 'sheetHard2' : 'sheetHard1') : 'sheetEasy1';
}

export async function handleUsage(env, now = new Date(), limits = { geminiDaily: 40, dailyNew: 70 }) {
  const day = utcDay(now);
  const kv = env.IMAGES;
  const read = async (k) => (kv ? parseInt((await kv.get(k)) || '0', 10) || 0 : 0);
  const gemCap = env.GEMINI_API_KEY ? capOf(env.GEMINI_DAILY_CAP, limits.geminiDaily) : 0;
  const fluxCap = env.AI ? capOf(env.FLUX_DAILY_CAP, limits.dailyNew) : 0;
  let gem = await read(`quota:gemini:${day}`);
  let flux = await read(`quota:flux:${day}`);
  if (gemCap && kv && (await kv.get(`exhausted:gemini:${day}`))) gem = Math.max(gem, gemCap);
  if (fluxCap && kv && ((await kv.get(`exhausted:flux:${day}`)) || (await kv.get(`exhausted:${day}`)))) flux = Math.max(flux, fluxCap);
  return jsonRes({ day, gemini: { used: gem, cap: gemCap }, flux: { used: flux, cap: fluxCap }, resetAt: nextResetAt(now) }, 200, 30);
}

/** Ghi/cập nhật mẫu có sẵn sau khi một ảnh AI (preview/sheet) vừa được lưu. Không bao giờ ném lỗi. */
export async function recordGallery(env, plan, hasKey, now = new Date()) {
  try {
    const kv = env.IMAGES;
    if (!kv || !plan || !HAS_KEYS.includes(hasKey)) return;
    const id = await galleryId(plan);
    const key = GALLERY_PREFIX + id;
    let cur = null;
    try { cur = JSON.parse((await kv.get(key)) || 'null'); } catch { cur = null; }
    const has = { ...Object.fromEntries(HAS_KEYS.map((k) => [k, false])), ...(cur?.has || {}), [hasKey]: true };
    const title = String(plan.title || '').slice(0, 60);
    const createdAt = cur?.createdAt || now.toISOString();
    const slim = { title, ground: plan.ground, sky: plan.sky, items: plan.items.map((i) => ({ type: i.type, label: i.label, variant: i.variant, count: i.count })) };
    await kv.put(key, JSON.stringify({ title, plan: slim, createdAt, has }), { metadata: { title, createdAt, has } });
  } catch (e) {
    console.warn('gallery record failed:', e?.message);
  }
}

/** Ảnh lấy từ cache (tạo trước khi có gallery) → ghi vào gallery nếu chưa có, tránh ghi KV thừa. */
export async function ensureGallery(env, plan, hasKey) {
  try {
    const id = await galleryId(plan);
    const cur = JSON.parse((await env.IMAGES.get(GALLERY_PREFIX + id)) || 'null');
    if (cur?.has?.[hasKey]) return;
  } catch { /* ghi lại */ }
  await recordGallery(env, plan, hasKey);
}

export async function loadGalleryPlan(env, id) {
  if (!env.IMAGES || !ID_RE.test(String(id))) return null;
  try {
    const v = JSON.parse((await env.IMAGES.get(GALLERY_PREFIX + id)) || 'null');
    const plan = v && sanitizePlan(v.plan);
    return plan ? { id, plan, title: v.title, createdAt: v.createdAt, has: v.has || {} } : null;
  } catch {
    return null;
  }
}

export async function handleGallery(request, env, pathname) {
  if (request.method !== 'GET') return jsonRes({ error: 'Dùng GET' }, 405);
  if (!env.IMAGES) return jsonRes({ items: [] }, 200, 60);
  const rest = pathname.slice('/api/gallery'.length).replace(/^\//, '');
  if (rest) {
    const g = await loadGalleryPlan(env, rest);
    return g ? jsonRes(g, 200, 60) : jsonRes({ error: 'Không tìm thấy mẫu' }, 404);
  }
  const all = [];
  let cursor;
  for (let i = 0; i < 5; i++) {
    const r = await env.IMAGES.list({ prefix: GALLERY_PREFIX, cursor, limit: 1000 });
    for (const k of r.keys || []) {
      const m = k.metadata || {};
      if (m.title) all.push({ id: k.name.slice(GALLERY_PREFIX.length), title: m.title, createdAt: m.createdAt || '', has: m.has || {} });
    }
    if (r.list_complete || !r.cursor) break;
    cursor = r.cursor;
  }
  all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return jsonRes(all.slice(0, GALLERY_MAX), 200, 60);
}
