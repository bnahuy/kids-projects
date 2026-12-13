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

export function geminiUrls(env) {
  const model = env.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_MODEL;
  const path = `models/${encodeURIComponent(model)}:generateContent`;
  const urls = {
    direct: `https://generativelanguage.googleapis.com/v1beta/${path}`,
  };
  if (env.CF_ACCOUNT_ID && env.AI_GATEWAY_ID) {
    urls.gateway = `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.AI_GATEWAY_ID}/google-ai-studio/v1beta/${path}`;
  }
  return urls;
}

export function buildBody(prompt, ref) {
  const parts = [{ text: prompt }];
  if (ref) parts.push({ inline_data: { mime_type: ref.mime, data: ref.data } });
  return { contents: [{ parts }], generationConfig: { responseModalities: ['IMAGE'] } };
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

async function call(url, key, body, fetchImpl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), GEMINI_TIMEOUT_MS);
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

/** Trả {bytes, ct}. Lỗi ném GeminiError (không bao giờ chứa key). */
export async function runGemini(env, prompt, ref = null, fetchImpl = fetch) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new GeminiError('no key');
  const urls = geminiUrls(env);
  const body = buildBody(prompt, ref);
  let json;
  try {
    if (urls.gateway) {
      try {
        json = await call(urls.gateway, key, body, fetchImpl);
      } catch (e) {
        // 401/404 từ gateway = lỗi cấu hình gateway (vd. gateway bật authentication) → gọi thẳng Google
        const retry = !(e instanceof GeminiError) || e.status >= 500 || e.status === 401 || e.status === 404;
        console.warn('gemini gateway failed:', e?.message);
        if (!retry) throw e;
        json = await call(urls.direct, key, body, fetchImpl);
      }
    } else {
      json = await call(urls.direct, key, body, fetchImpl);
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
