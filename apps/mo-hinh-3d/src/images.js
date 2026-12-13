// /api/img/*: ảnh AI (Gemini ưu tiên, rồi FLUX) cache vĩnh viễn trong KV, có giới hạn ngân sách.
import { TYPES, sanitizePlan } from '../public/js/planner.js';
import { stickerPrompt, previewPrompt, stickerPromptGemini, previewPromptGemini, stickerKey, stickerKeyV2, previewKey, previewKeyV2, sheetPrompt, sheetKey, slug } from './prompts.js';
import { runFlux, seedOf, isQuotaError } from './providers/flux.js';
import { runGemini, isGeminiQuota, DEFAULT_SHEET_MODEL, DEFAULT_SHEET_ASPECT, SHEET_TIMEOUT_MS } from './providers/gemini.js';
import { bytesToB64 } from './providers/common.js';
import { gateAi } from './session.js';
import { recordGallery, ensureGallery, whichKey, loadGalleryPlan } from './gallery.js';

export const LIMITS = { dailyNew: 70, geminiDaily: 40, perIpHour: 20, perSession: 12, quotaTtl: 172800 };
export { isQuotaError };

const noStore = { 'cache-control': 'no-store' };
const err = (status, error, extra = {}) =>
  new Response(JSON.stringify({ error, ...extra }), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...noStore } });

export const QUOTA_MSG = 'Hôm nay hết lượt vẽ hình AI, con dùng hình vẽ sẵn nhé';

const today = (now = new Date()) => now.toISOString().slice(0, 10);
const hourKey = (now = new Date()) => now.toISOString().slice(0, 13);
const capOf = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);

async function counter(kv, key) {
  return parseInt((await kv.get(key)) || '0', 10) || 0;
}

function imageResponse(bytes, ct, provider, hit, quota = null) {
  return new Response(bytes, {
    headers: {
      'content-type': ct, 'cache-control': 'public, max-age=31536000, immutable', 'x-cache': hit ? 'HIT' : 'MISS', 'x-provider': provider,
      ...(quota ? { 'x-quota-used': String(quota.used), 'x-quota-cap': String(quota.cap) } : {}),
    },
  });
}

async function lookup(kv, keys, provider) {
  for (const k of keys) {
    const c = await kv.getWithMetadata(k, { type: 'arrayBuffer' });
    if (c?.value) return imageResponse(c.value, c.metadata?.ct || 'image/png', provider, true);
  }
  return null;
}

const refCache = new Map();
async function loadAsset(env, request, path, mime) {
  if (refCache.has(path)) return refCache.get(path);
  if (!env.ASSETS) return null;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
    if (!res.ok) return null;
    const v = { mime, data: bytesToB64(await res.arrayBuffer()) };
    refCache.set(path, v);
    return v;
  } catch {
    return null;
  }
}
const loadRef = (env, request) => loadAsset(env, request, '/assets/style-ref.png', 'image/png');
/** Ảnh tham chiếu trang A4 (V5: chỉ 1 ảnh, <=640px) cho bố cục trang; phong cách đã nằm trong prompt. */
const loadSheetRefs = async (env, request) => {
  const r = await loadAsset(env, request, '/assets/teacher-sheet-ref-sm.jpg', 'image/jpeg');
  return r ? [r] : [];
};
export const _resetRefCache = () => refCache.clear();

/**
 * spec: { flux:{keys:[v2,v1],key,prompt}, gemini:{key,prompt,ref}, width, height }
 * Lấy ảnh từ KV hoặc tạo mới: Gemini -> FLUX -> 429 (client dùng SVG).
 * Trang sheet: spec = { geminiOnly:true, regen, gemini:{key,prompt,refs:true,model,aspectRatio,timeoutMs} } (không có FLUX).
 */
export async function getOrCreate(env, request, spec, now = new Date()) {
  const kv = env.IMAGES;
  if (!kv) return err(503, 'Chưa cấu hình kho ảnh', { code: 'no-kv' });
  const day = today(now);
  const hasGemini = !!env.GEMINI_API_KEY;
  const gemCap = capOf(env.GEMINI_DAILY_CAP, LIMITS.geminiDaily);
  const fluxCap = capOf(env.FLUX_DAILY_CAP, LIMITS.dailyNew);

  const gemUsable = async () =>
    hasGemini && !(await kv.get(`exhausted:gemini:${day}`)) && (await counter(kv, `quota:gemini:${day}`)) < gemCap;

  let gemOk = await gemUsable();
  if (spec.geminiOnly) {
    if (!hasGemini) return err(429, 'Chưa có AI vẽ trang', { code: 'no-gemini' });
    if (!spec.regen) {
      const hit = await lookup(kv, [spec.gemini.key], 'gemini');
      if (hit) return hit;
    }
    if (!gemOk) return err(429, QUOTA_MSG, { code: 'daily-cap' });
  } else if (gemOk) {
    const hit = await lookup(kv, [spec.gemini.key], 'gemini');
    if (hit) return hit;
  } else {
    const hit = await lookup(kv, spec.flux.keys, 'flux');
    if (hit) return hit;
  }

  if (!spec.geminiOnly && !hasGemini && !env.AI) return err(503, 'Chưa có AI', { code: 'no-ai' });

  // Từ đây phải gọi AI mới: kiểm tra Origin + phiên Turnstile
  const gate = await gateAi(request, env);
  if (gate.res) return gate.res;

  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  const rlKey = `rl:${ip}:${hourKey(now)}`;
  const rl = await counter(kv, rlKey);
  if (rl >= LIMITS.perIpHour) return err(429, 'Con đợi một lát rồi thử lại nhé', { code: 'rate' });

  let sessKey = null;
  if (gate.sid) {
    sessKey = `sess:${gate.sid}`;
    const used = await counter(kv, sessKey);
    if (used >= LIMITS.perSession) return err(429, 'Con đã tạo nhiều hình rồi, con dùng hình vẽ sẵn nhé', { code: 'session-cap' });
    await kv.put(sessKey, String(used + 1), { expirationTtl: 7500 });
  }
  await kv.put(rlKey, String(rl + 1), { expirationTtl: 3700 });

  // 1) Gemini
  if (gemOk) {
    const qk = `quota:gemini:${day}`;
    const used = await counter(kv, qk);
    await kv.put(qk, String(used + 1), { expirationTtl: LIMITS.quotaTtl });
    try {
      const g = spec.gemini;
      const refs = g.refs ? await loadSheetRefs(env, request) : g.ref ? await loadRef(env, request) : null;
      const out = await runGemini(env, g.prompt, refs, fetch, { model: g.model, aspectRatio: g.aspectRatio, timeoutMs: g.timeoutMs });
      await kv.put(g.key, out.bytes, { metadata: { ct: out.ct } });
      if (spec.onSaved) await spec.onSaved();
      return imageResponse(out.bytes, out.ct, 'gemini', false, { used: used + 1, cap: gemCap });
    } catch (e) {
      console.warn('gemini failed:', e?.message);
      const quotaHit = isGeminiQuota(e);
      if (quotaHit) await kv.put(`exhausted:gemini:${day}`, '1', { expirationTtl: 3600 });
      if (spec.geminiOnly) return quotaHit ? err(429, QUOTA_MSG, { code: 'daily-cap' }) : err(502, 'Không vẽ được trang', { code: 'ai-error' });
      // rơi xuống FLUX; ảnh FLUX đã cache thì dùng luôn
      const hit = await lookup(kv, spec.flux.keys, 'flux');
      if (hit) return hit;
    }
  }

  // 2) FLUX
  if (!env.AI) return err(hasGemini ? 502 : 503, hasGemini ? 'Không vẽ được hình' : 'Chưa có AI', { code: hasGemini ? 'ai-error' : 'no-ai' });
  if (await kv.get(`exhausted:flux:${day}`) || await kv.get(`exhausted:${day}`)) return err(429, QUOTA_MSG, { code: 4006 });
  const fk = `quota:flux:${day}`;
  const fused = await counter(kv, fk);
  if (fused >= fluxCap) return err(429, QUOTA_MSG, { code: 'daily-cap' });
  await kv.put(fk, String(fused + 1), { expirationTtl: LIMITS.quotaTtl });
  let out;
  try {
    out = await runFlux(env, spec.flux.prompt, spec.width, spec.height, seedOf(spec.flux.key));
  } catch (e) {
    if (isQuotaError(e)) {
      await kv.put(`exhausted:flux:${day}`, '1', { expirationTtl: LIMITS.quotaTtl });
      return err(429, QUOTA_MSG, { code: 4006 });
    }
    return err(502, 'Không vẽ được hình', { code: 'ai-error' });
  }
  await kv.put(spec.flux.key, out.bytes, { metadata: { ct: out.ct } });
  if (spec.onSaved) await spec.onSaved();
  return imageResponse(out.bytes, out.ct, 'flux', false, { used: fused + 1, cap: fluxCap });
}

export async function handleSticker(request, env) {
  const u = new URL(request.url);
  const type = u.searchParams.get('type') || '';
  const label = (u.searchParams.get('label') || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
  const variant = (u.searchParams.get('variant') || '').toLowerCase();
  if (!TYPES.includes(type) || type === 'sign') return err(400, 'type không hợp lệ');
  if (variant && !/^[a-z]{1,12}$/.test(variant)) return err(400, 'variant không hợp lệ');
  const fluxKey = stickerKeyV2('flux', type, label, variant);
  return getOrCreate(env, request, {
    width: 512,
    height: 512,
    flux: { key: fluxKey, keys: [fluxKey, stickerKey(type, label, variant)], prompt: stickerPrompt(type, label, variant) },
    gemini: { key: stickerKeyV2('gemini', type, label, variant), prompt: stickerPromptGemini(type, label, variant), ref: true },
  });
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
  // ?id=<mẫu có sẵn> (thumbnail trang chủ) hoặc ?plan=<base64>
  const gid = u.searchParams.get('id');
  const plan = gid ? (await loadGalleryPlan(env, gid))?.plan : decodePlanParam(u.searchParams.get('plan'));
  if (!plan) return err(400, 'plan không hợp lệ');
  const fluxKey = await previewKeyV2('flux', plan, level);
  const res = await getOrCreate(env, request, {
    onSaved: () => recordGallery(env, plan, whichKey('preview', level)),
    width: 768,
    height: 512,
    flux: { key: fluxKey, keys: [fluxKey, await previewKey(plan, level)], prompt: previewPrompt(plan, level) },
    gemini: { key: await previewKeyV2('gemini', plan, level), prompt: previewPromptGemini(plan, level), ref: false },
  });
  if (!gid && res.status === 200 && res.headers.get('x-cache') === 'HIT') await ensureGallery(env, plan, whichKey('preview', level));
  return res;
}

export async function handleSheet(request, env) {
  const u = new URL(request.url);
  const level = u.searchParams.get('level') === 'hard' ? 'hard' : u.searchParams.get('level') === 'easy' ? 'easy' : null;
  if (!level) return err(400, 'level phải là easy hoặc hard');
  const page = parseInt(u.searchParams.get('page') || '1', 10);
  if (page !== 1 && !(page === 2 && level === 'hard')) return err(400, 'page không hợp lệ');
  const plan = decodePlanParam(u.searchParams.get('plan'));
  if (!plan) return err(400, 'plan không hợp lệ');
  const res = await getOrCreate(env, request, {
    onSaved: () => recordGallery(env, plan, whichKey('sheet', level, page)),
    geminiOnly: true,
    regen: u.searchParams.get('regen') === '1',
    gemini: {
      key: await sheetKey(plan, level, page),
      prompt: sheetPrompt(plan, level, page),
      refs: true,
      model: env.GEMINI_SHEET_MODEL || DEFAULT_SHEET_MODEL,
      aspectRatio: env.GEMINI_SHEET_ASPECT || DEFAULT_SHEET_ASPECT,
      timeoutMs: SHEET_TIMEOUT_MS,
    },
  });
  // "Vẽ lại" ghi đè KV nên trình duyệt không được giữ bản cũ vĩnh viễn: luôn hỏi lại (KV hit rẻ, không tốn AI)
  if (!res.ok) return res;
  const h = new Headers(res.headers);
  h.set('cache-control', 'no-cache');
  return new Response(res.body, { status: res.status, headers: h });
}

export async function handleImage(request, env, pathname) {
  if (request.method !== 'GET') return err(405, 'Dùng GET');
  if (pathname === '/api/img/sticker') return handleSticker(request, env);
  if (pathname === '/api/img/preview') return handlePreview(request, env);
  if (pathname === '/api/img/sheet') return handleSheet(request, env);
  return err(404, 'Không tìm thấy');
}
export { slug };
