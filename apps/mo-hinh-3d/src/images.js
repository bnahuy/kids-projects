// /api/img/*: ảnh FLUX (Workers AI) cache vĩnh viễn trong KV, có giới hạn ngân sách.
import { TYPES, sanitizePlan } from '../public/js/planner.js';
import { MODEL, stickerPrompt, previewPrompt, stickerKey, previewKey, slug } from './prompts.js';

export const LIMITS = { dailyNew: 70, perIpHour: 20, quotaTtl: 172800 };

const noStore = { 'cache-control': 'no-store' };
const err = (status, error, extra = {}) =>
  new Response(JSON.stringify({ error, ...extra }), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...noStore } });

export const QUOTA_MSG = 'Hôm nay hết lượt vẽ hình AI, con dùng hình vẽ sẵn nhé';

const today = (now = new Date()) => now.toISOString().slice(0, 10);
const hourKey = (now = new Date()) => now.toISOString().slice(0, 13);

export function isQuotaError(e) {
  const m = String(e?.message ?? e ?? '');
  return /\b4006\b/.test(m) || /daily free allocation|used up your daily/i.test(m);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sniff(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return 'image/webp';
  return null;
}

function seedOf(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483647;
}

async function runFlux(env, prompt, width, height, seed) {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', String(width));
  form.append('height', String(height));
  form.append('seed', String(seed));
  const r = new Response(form);
  const res = await env.AI.run(MODEL, { multipart: { body: r.body, contentType: r.headers.get('content-type') } });
  const b64 = typeof res === 'string' ? res : res?.image;
  if (!b64 || typeof b64 !== 'string') throw new Error('no image in AI response');
  const bytes = b64ToBytes(b64);
  const ct = sniff(bytes);
  if (!ct) throw new Error('unknown image format');
  return { bytes, ct };
}

async function counter(kv, key) {
  return parseInt((await kv.get(key)) || '0', 10) || 0;
}

function imageResponse(bytes, ct, hit) {
  return new Response(bytes, {
    headers: { 'content-type': ct, 'cache-control': 'public, max-age=31536000, immutable', 'x-cache': hit ? 'HIT' : 'MISS' },
  });
}

/** Lấy ảnh từ KV, hoặc tạo mới nếu còn ngân sách. */
export async function getOrCreate(env, request, key, prompt, width, height, now = new Date()) {
  const kv = env.IMAGES;
  if (!kv) return err(503, 'Chưa cấu hình kho ảnh', { code: 'no-kv' });
  const cached = await kv.getWithMetadata(key, { type: 'arrayBuffer' });
  if (cached?.value) return imageResponse(cached.value, cached.metadata?.ct || 'image/png', true);

  if (!env.AI) return err(503, 'Chưa có AI', { code: 'no-ai' });
  const day = today(now);
  if (await kv.get('exhausted:' + day)) return err(429, QUOTA_MSG, { code: 4006 });

  const used = await counter(kv, 'quota:' + day);
  if (used >= LIMITS.dailyNew) return err(429, QUOTA_MSG, { code: 'daily-cap' });

  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  const rlKey = `rl:${ip}:${hourKey(now)}`;
  const rl = await counter(kv, rlKey);
  if (rl >= LIMITS.perIpHour) return err(429, 'Con đợi một lát rồi thử lại nhé', { code: 'rate' });

  // đếm trước khi gọi để các request song song không vượt ngân sách quá nhiều
  await kv.put('quota:' + day, String(used + 1), { expirationTtl: LIMITS.quotaTtl });
  await kv.put(rlKey, String(rl + 1), { expirationTtl: 3700 });

  let out;
  try {
    out = await runFlux(env, prompt, width, height, seedOf(key));
  } catch (e) {
    if (isQuotaError(e)) {
      await kv.put('exhausted:' + day, '1', { expirationTtl: LIMITS.quotaTtl });
      return err(429, QUOTA_MSG, { code: 4006 });
    }
    return err(502, 'Không vẽ được hình', { code: 'ai-error' });
  }
  await kv.put(key, out.bytes, { metadata: { ct: out.ct } });
  return imageResponse(out.bytes, out.ct, false);
}

export async function handleSticker(request, env) {
  const u = new URL(request.url);
  const type = u.searchParams.get('type') || '';
  const label = (u.searchParams.get('label') || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
  const variant = (u.searchParams.get('variant') || '').toLowerCase();
  if (!TYPES.includes(type) || type === 'sign') return err(400, 'type không hợp lệ');
  if (variant && !/^[a-z]{1,12}$/.test(variant)) return err(400, 'variant không hợp lệ');
  const key = stickerKey(type, label, variant);
  return getOrCreate(env, request, key, stickerPrompt(type, label, variant), 512, 512);
}

export function decodePlanParam(s) {
  if (!s || s.length > 3000) return null;
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    return sanitizePlan(JSON.parse(json));
  } catch {
    return null;
  }
}

export async function handlePreview(request, env) {
  const u = new URL(request.url);
  const level = u.searchParams.get('level') === 'hard' ? 'hard' : u.searchParams.get('level') === 'easy' ? 'easy' : null;
  if (!level) return err(400, 'level phải là easy hoặc hard');
  const plan = decodePlanParam(u.searchParams.get('plan'));
  if (!plan) return err(400, 'plan không hợp lệ');
  const key = await previewKey(plan, level);
  return getOrCreate(env, request, key, previewPrompt(plan, level), 768, 512);
}

export async function handleImage(request, env, pathname) {
  if (request.method !== 'GET') return err(405, 'Dùng GET');
  if (pathname === '/api/img/sticker') return handleSticker(request, env);
  if (pathname === '/api/img/preview') return handlePreview(request, env);
  return err(404, 'Không tìm thấy');
}
export { slug };
