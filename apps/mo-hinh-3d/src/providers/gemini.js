// Provider Gemini (Nano Banana) qua Cloudflare AI Gateway, lỗi 5xx/mạng thì gọi thẳng Google một lần.
import { b64ToBytes, sniff } from './common.js';

export const GEMINI_TIMEOUT_MS = 25000;
export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite-image';

export class GeminiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

/** Lỗi hết hạn mức / thanh toán / giới hạn tốc độ: chuyển sang provider khác. */
export function isGeminiQuota(e) {
  if (e?.status === 429 || e?.status === 403) return true;
  return /quota|billing|RESOURCE_EXHAUSTED/i.test(String(e?.message ?? ''));
}

export const DEFAULT_SHEET_MODEL = 'gemini-3.1-flash-image';
export const DEFAULT_SHEET_ASPECT = '2:3';
export const SHEET_TIMEOUT_MS = 70000;

export function geminiUrls(env, modelOverride) {
  const model = modelOverride || env.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_MODEL;
  const path = `models/${encodeURIComponent(model)}:generateContent`;
  const urls = {
    direct: `https://generativelanguage.googleapis.com/v1beta/${path}`,
  };
  if (env.CF_ACCOUNT_ID && env.AI_GATEWAY_ID) {
    urls.gateway = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.AI_GATEWAY_ID}/google-ai-studio/v1beta/${path}`;
  }
  return urls;
}

/** ref: một ảnh tham chiếu {mime,data}, hoặc mảng nhiều ảnh (theo thứ tự). aspectRatio (tuỳ chọn) -> imageConfig. */
export function buildBody(prompt, ref, { aspectRatio } = {}) {
  const parts = [{ text: prompt }];
  for (const r of [].concat(ref || [])) if (r) parts.push({ inline_data: { mime_type: r.mime, data: r.data } });
  const generationConfig = { responseModalities: ['IMAGE'] };
  if (aspectRatio) generationConfig.imageConfig = { aspectRatio };
  return { contents: [{ parts }], generationConfig };
}

export function extractImage(json) {
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  for (const p of parts) {
    const d = p?.inlineData?.data ?? p?.inline_data?.data;
    if (typeof d === 'string' && d) return d;
  }
  return null;
}

async function call(url, key, body, fetchImpl, timeoutMs = GEMINI_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      let detail = '';
      try { const er = (await res.json())?.error; detail = String(er?.status || '') + (er?.message ? ' - ' + String(er.message).replace(key, '***').slice(0, 200) : ''); } catch { /* bỏ qua */ }
      throw new GeminiError(`gemini http ${res.status}${detail ? ' ' + detail : ''}`, res.status);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function attempt(env, body, fetchImpl, { model, timeoutMs }) {
  const key = env.GEMINI_API_KEY;
  const urls = geminiUrls(env, model);
  if (urls.gateway) {
    try {
      return await call(urls.gateway, key, body, fetchImpl, timeoutMs);
    } catch (e) {
      // 401/404 từ gateway = lỗi cấu hình gateway (vd. gateway bật authentication) → gọi thẳng Google
      const retry = !(e instanceof GeminiError) || e.status >= 500 || e.status === 401 || e.status === 404;
      console.warn('gemini gateway failed:', e?.message);
      if (!retry) throw e;
    }
  }
  return call(urls.direct, key, body, fetchImpl, timeoutMs);
}

/**
 * Trả {bytes, ct}. Lỗi ném GeminiError (không bao giờ chứa key).
 * opts: {model, aspectRatio, timeoutMs}. API bỏ qua aspectRatio thì vẫn nhận ảnh; API từ chối imageConfig (400) thì thử lại không có.
 */
export async function runGemini(env, prompt, ref = null, fetchImpl = fetch, opts = {}) {
  if (!env.GEMINI_API_KEY) throw new GeminiError('no key');
  const { model, aspectRatio, timeoutMs } = opts;
  let json;
  try {
    try {
      json = await attempt(env, buildBody(prompt, ref, { aspectRatio }), fetchImpl, { model, timeoutMs });
    } catch (e) {
      if (aspectRatio && e instanceof GeminiError && e.status === 400 && /imageConfig|aspect/i.test(e.message)) {
        json = await attempt(env, buildBody(prompt, ref), fetchImpl, { model, timeoutMs });
      } else throw e;
    }
  } catch (e) {
    if (e instanceof GeminiError) throw e;
    throw new GeminiError(e?.name === 'AbortError' ? 'gemini timeout' : 'gemini network error');
  }
  const b64 = extractImage(json);
  if (!b64) throw new GeminiError('gemini returned no image');
  const bytes = b64ToBytes(b64);
  const ct = sniff(bytes);
  if (!ct) throw new GeminiError('gemini unknown image format');
  return { bytes, ct };
}
