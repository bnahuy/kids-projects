// Turnstile + cookie phiên (HMAC) + kiểm tra Origin cho các route gọi AI.
export const COOKIE = 'mh3d_s';
export const SESSION_TTL_S = 7200;
export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0));
};

async function hmacKey(secret, usage) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage);
}

export async function ipHash(ip, secret) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(`${ip}|${secret}`));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const clientIp = (request) => request.headers.get('cf-connecting-ip') || 'anon';

export async function signSession(secret, ip, now = Date.now()) {
  const payload = b64u(enc.encode(JSON.stringify({ exp: Math.floor(now / 1000) + SESSION_TTL_S, ip: await ipHash(ip, secret) })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), enc.encode(payload));
  return `${payload}.${b64u(sig)}`;
}

/** Trả {sid} nếu cookie hợp lệ, ngược lại null. */
export async function verifySession(secret, token, ip, now = Date.now()) {
  if (!token || typeof token !== 'string' || token.length > 400) return null;
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra !== undefined) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, ['verify']), fromB64u(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64u(payload)));
    if (!(data.exp * 1000 > now)) return null;
    if (data.ip !== (await ipHash(ip, secret))) return null;
    return { sid: sig.slice(0, 32) };
  } catch {
    return null;
  }
}

export function readCookie(request, name = COOKIE) {
  const h = request.headers.get('cookie') || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

/** Origin/Referer phải cùng host với request (hoặc localhost). */
export function originAllowed(request) {
  const self = new URL(request.url).host;
  const ok = (v) => {
    try {
      const u = new URL(v);
      return u.host === self || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    } catch {
      return false;
    }
  };
  const origin = request.headers.get('origin');
  if (origin) return ok(origin);
  const ref = request.headers.get('referer');
  if (ref) return ok(ref);
  return false;
}

const jsonRes = (obj, status, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });

/**
 * Cổng cho việc gọi AI mới. Trả {res} nếu bị chặn, hoặc {sid} (có thể undefined khi chưa bật Turnstile).
 */
export async function gateAi(request, env) {
  if (!env.TURNSTILE_SECRET) return { sid: undefined };
  if (!originAllowed(request)) return { res: jsonRes({ error: 'bad_origin' }, 403) };
  const s = await verifySession(env.TURNSTILE_SECRET, readCookie(request), clientIp(request));
  if (!s) return { res: jsonRes({ error: 'need_session' }, 401) };
  return { sid: s.sid };
}

export async function handleSession(request, env, fetchImpl = fetch) {
  if (request.method !== 'POST') return jsonRes({ error: 'Dùng POST' }, 405, { allow: 'POST' });
  if (!env.TURNSTILE_SECRET) return jsonRes({ ok: true, skipped: true }, 200);
  if (!originAllowed(request)) return jsonRes({ error: 'bad_origin' }, 403);
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonRes({ error: 'JSON không hợp lệ' }, 400);
  }
  const token = String(body?.token ?? '').slice(0, 2100);
  if (!token) return jsonRes({ error: 'thiếu token' }, 400);
  const ip = clientIp(request);
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  if (ip !== 'anon') form.set('remoteip', ip);
  let verdict;
  try {
    const r = await fetchImpl(SITEVERIFY, { method: 'POST', body: form });
    verdict = await r.json();
  } catch {
    return jsonRes({ error: 'verify_failed' }, 502);
  }
  if (!verdict?.success) return jsonRes({ error: 'turnstile_failed' }, 403);
  const value = await signSession(env.TURNSTILE_SECRET, ip);
  return jsonRes({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${value}; Path=/; Max-Age=${SESSION_TTL_S}; HttpOnly; Secure; SameSite=Strict` });
}

/** Cấu hình công khai cho client: chỉ trả sitekey khi đã bật Turnstile. */
export function handleConfig(env) {
  return jsonRes({ turnstileSitekey: env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY ? env.TURNSTILE_SITEKEY : '' }, 200);
}
