// Phiên Turnstile ở trình duyệt: lấy token -> POST /api/session -> cookie HttpOnly.
// Nếu script Turnstile không tải được thì trả false (trang vẫn dùng ảnh đã cache và hình vẽ sẵn).
export const NO_SESSION_NOTE = 'Chưa kiểm tra an toàn được nên mình dùng hình vẽ sẵn nhé';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SESSION_MS = 110 * 60 * 1000;
const state = { cfg: null, okUntil: 0, failedAt: 0, inflight: null };

export function sessionAvailable() {
  return !(state.failedAt && Date.now() - state.failedAt < 60000);
}

async function loadConfig() {
  if (state.cfg) return state.cfg;
  try {
    const r = await fetch('/api/config');
    state.cfg = r.ok ? await r.json() : { turnstileSitekey: '' };
  } catch {
    state.cfg = { turnstileSitekey: '' };
  }
  return state.cfg;
}

function loadScript(timeoutMs = 8000) {
  if (globalThis.turnstile) return Promise.resolve(globalThis.turnstile);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const timer = setTimeout(() => { s.remove(); reject(new Error('turnstile script timeout')); }, timeoutMs);
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => { clearTimeout(timer); globalThis.turnstile ? resolve(globalThis.turnstile) : reject(new Error('no turnstile')); };
    s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('turnstile script blocked')); };
    document.head.appendChild(s);
  });
}

async function getToken(sitekey, timeoutMs = 25000) {
  const ts = await loadScript();
  return new Promise((resolve, reject) => {
    const box = document.createElement('div');
    box.className = 'ts-box';
    document.body.appendChild(box);
    let id;
    const done = (fn, v) => {
      clearTimeout(timer);
      try { ts.remove(id); } catch { /* bỏ qua */ }
      box.remove();
      fn(v);
    };
    const timer = setTimeout(() => done(reject, new Error('turnstile timeout')), timeoutMs);
    try {
      id = ts.render(box, {
        sitekey,
        appearance: 'interaction-only',
        callback: (t) => done(resolve, t),
        'error-callback': () => done(reject, new Error('turnstile error')),
        'timeout-callback': () => done(reject, new Error('turnstile expired')),
      });
    } catch (e) {
      done(reject, e);
    }
  });
}

async function establish() {
  const { turnstileSitekey } = await loadConfig();
  if (!turnstileSitekey) return true; // chưa bật Turnstile (dev)
  const token = await getToken(turnstileSitekey);
  const r = await fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
  if (!r.ok) throw new Error('session http ' + r.status);
  return true;
}

/** Đảm bảo có phiên. Không bao giờ ném lỗi: trả true/false. */
export function ensureSession({ force = false } = {}) {
  if (!force && Date.now() < state.okUntil) return Promise.resolve(true);
  if (!force && !sessionAvailable()) return Promise.resolve(false);
  if (state.inflight) return state.inflight;
  state.inflight = establish()
    .then(() => { state.okUntil = Date.now() + SESSION_MS; state.failedAt = 0; return true; })
    .catch((e) => { console.warn('session:', e?.message || e); state.okUntil = 0; state.failedAt = Date.now(); return false; })
    .finally(() => { state.inflight = null; });
  return state.inflight;
}
