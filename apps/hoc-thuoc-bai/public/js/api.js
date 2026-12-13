import { loadScript } from './util.js';

let cfg = null;
export async function getConfig() {
  if (!cfg) { try { cfg = await (await fetch('/api/config')).json(); } catch { cfg = {}; } }
  return cfg;
}
export async function getUsage() {
  try { return await (await fetch('/api/usage')).json(); } catch { return null; }
}

let sessionOk = false;
async function ensureSession(force = false) {
  const { turnstileSitekey } = await getConfig();
  if (!turnstileSitekey || (sessionOk && !force)) return;
  await loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', 10000);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:50';
  document.body.appendChild(box);
  try {
    const token = await new Promise((resolve, reject) => {
      window.turnstile.render(box, { sitekey: turnstileSitekey, callback: resolve, 'error-callback': () => reject(new Error('turnstile')), 'timeout-callback': () => reject(new Error('turnstile')) });
    });
    const r = await fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
    if (!r.ok) throw new Error('session');
    sessionOk = true;
  } finally { box.remove(); }
}

async function post(path, body) {
  await ensureSession();
  let r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) { await ensureSession(true); r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.message || 'Có lỗi, con thử lại nhé'), { status: r.status });
  return data;
}
export const createLesson = (text) => post('/api/lesson', { text });
export const aiOcr = (image) => post('/api/ocr', { image });
