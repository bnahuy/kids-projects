// Xử lý ảnh sticker (nền trắng) thành mảnh cắt: đường cắt bám viền + tab "Gấp đế".
// Phần thuần (mask, dilate, contour) chạy được trong Node để test; phần canvas chỉ chạy ở trình duyệt.
import { ensureSession, NO_SESSION_NOTE } from './session.js';

/** Mask nền không trắng: 1 = có hình. img = {data: RGBA, width, height}. */
export function maskFromRGBA(img, { thr = 232 } = {}) {
  const { data, width: w, height: h } = img;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3];
    if (a < 24) continue;
    const mn = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    if (mn < thr) m[i] = 1;
  }
  return m;
}

/** Giữ các mảng liền nhau đủ lớn (bỏ đốm nhiễu). */
export function keepMainBlobs(mask, w, h, minFrac = 0.02) {
  const lab = new Int32Array(w * h);
  const sizes = [0];
  let n = 0;
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s]) continue;
    n++;
    let cnt = 0;
    stack.push(s);
    lab[s] = n;
    while (stack.length) {
      const p = stack.pop();
      cnt++;
      const x = p % w;
      const y = (p / w) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (mask[q] && !lab[q]) {
            lab[q] = n;
            stack.push(q);
          }
        }
    }
    sizes.push(cnt);
  }
  const biggest = Math.max(0, ...sizes);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (lab[i] > 0 && sizes[lab[i]] >= biggest * minFrac) out[i] = 1;
  return out;
}

export function bbox(mask, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (mask[y * w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Giãn mask theo hình tròn bán kính r (pixel). */
export function dilate(mask, w, h, r) {
  const out = new Uint8Array(w * h);
  if (r <= 0) return mask.slice();
  const hw = [];
  for (let dy = -r; dy <= r; dy++) hw.push(Math.floor(Math.sqrt(r * r - dy * dy) + 1e-9));
  const diff = new Int32Array((w + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        const k = hw[dy + r];
        diff[yy * (w + 1) + Math.max(0, x - k)]++;
        diff[yy * (w + 1) + Math.min(w, x + k + 1)]--;
      }
    }
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = 0; x < w; x++) {
      acc += diff[y * (w + 1) + x];
      if (acc > 0) out[y * w + x] = 1;
    }
  }
  return out;
}

/** Đường bao ngoài (các đỉnh ở góc pixel) của mảng lớn nhất. */
export function traceOuter(mask, w, h) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? mask[y * w + x] : 0);
  const V = (x, y) => y * (w + 1) + x;
  const next = new Map(); // đỉnh -> [các cạnh ra]
  const add = (x0, y0, x1, y1) => {
    const k = V(x0, y0);
    const e = { x0, y0, x: x1, y: y1, dx: x1 - x0, dy: y1 - y0, used: false };
    if (!next.has(k)) next.set(k, []);
    next.get(k).push(e);
  };
  // hình nằm bên phải hướng đi (toạ độ y xuống)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
  let best = null, bestArea = 0;
  for (const edges of next.values())
    for (const start of edges) {
      if (start.used) continue;
      const pts = [];
      let e = start;
      let cx = start.x0, cy = start.y0;
      let guard = 0;
      while (e && !e.used && guard++ < 4 * w * h + 10) {
        e.used = true;
        pts.push([cx, cy]);
        cx = e.x;
        cy = e.y;
        const outs = (next.get(V(cx, cy)) || []).filter((o) => !o.used);
        if (!outs.length) break;
        // ưu tiên rẽ trái để gộp các điểm chạm chéo
        const cross = (o) => e.dx * o.dy - e.dy * o.dx; // <0: rẽ trái (y xuống)
        outs.sort((a, b) => cross(a) - cross(b));
        e = outs[0];
      }
      if (pts.length < 4) continue;
      const area = Math.abs(polyArea(pts));
      if (area > bestArea) {
        bestArea = area;
        best = pts;
      }
    }
  return best;
}

export function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** Douglas-Peucker cho đường kín. */
export function simplifyClosed(pts, eps) {
  if (pts.length < 8) return pts;
  // cắt đôi tại 2 điểm xa nhau để tránh suy biến
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > fd) { fd = d; far = i; }
  }
  const a = rdp(pts.slice(0, far + 1), eps);
  const b = rdp([...pts.slice(far), pts[0]], eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const len = Math.hypot(bx - ax, by - ay) || 1e-9;
  let idx = -1, dmax = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax <= eps) return [pts[0], pts[pts.length - 1]];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}

/** Chaikin làm mượt đường kín; đỉnh pinned[i] (góc tab) giữ nguyên để tab vuông vắn. */
export function chaikin(pts, iters = 2, pinned = null) {
  let p = pts;
  let pin = pinned || pts.map(() => false);
  for (let k = 0; k < iters; k++) {
    const o = [];
    const op = [];
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length;
      const a = p[i], b = p[j];
      if (pin[i]) {
        o.push(a);
        op.push(true);
      }
      if (!pin[i]) {
        o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
        op.push(false);
      }
      if (!pin[j]) {
        o.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
        op.push(false);
      }
    }
    p = o;
    pin = op;
  }
  return p;
}

export function pathFrom(pts, pxPerMm, ox = 0, oy = 0) {
  const r = (v) => Math.round(v * 100) / 100;
  return 'M' + pts.map((p) => `${r(p[0] / pxPerMm + ox)},${r(p[1] / pxPerMm + oy)}`).join(' L') + ' Z';
}

/**
 * Tính đường cắt cho 1 sticker.
 * src: {data,width,height} RGBA gốc. spec: {boxW, boxH (mm, vùng hình, chưa tính tab), tabH, margin (mm), pxPerMm}
 * Trả về {path, crop:{x,y,w,h} (pixel nguồn), place:{x,y,w,h} (mm trong thẻ), tab:{x,y,w,h}} hoặc null.
 */
export function planSticker(src, spec) {
  const { boxW, boxH, tabH, margin = 3, pxPerMm = 3 } = spec;
  const { width: sw, height: sh } = src;
  const m0 = keepMainBlobs(maskFromRGBA(src), sw, sh);
  const bb = bbox(m0, sw, sh);
  if (!bb) return null;
  const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0;
  if (bw < 4 || bh < 4) return null;
  // vùng hình tối đa (chừa lề cho viền trắng ở 3 cạnh, chân chạm đường gấp)
  const availW = boxW - 2 * margin, availH = boxH - margin;
  const k = Math.min(availW / bw, availH / bh); // mm / pixel nguồn
  const dw = bw * k, dh = bh * k;
  const dx = (boxW - dw) / 2, dy = boxH - dh;
  // lưới đích
  const gw = Math.ceil(boxW * pxPerMm), gh = Math.ceil((boxH + tabH) * pxPerMm);
  const g = new Uint8Array(gw * gh);
  const foldRow = Math.round(boxH * pxPerMm);
  for (let ty = 0; ty < foldRow; ty++) {
    const sy0 = bb.y0 + Math.floor((ty / pxPerMm - dy) / k);
    const sy1 = bb.y0 + Math.ceil(((ty + 1) / pxPerMm - dy) / k);
    for (let tx = 0; tx < gw; tx++) {
      const sx0 = bb.x0 + Math.floor((tx / pxPerMm - dx) / k);
      const sx1 = bb.x0 + Math.ceil(((tx + 1) / pxPerMm - dx) / k);
      let hit = 0;
      for (let yy = Math.max(bb.y0, sy0); yy < Math.min(bb.y1, Math.max(sy1, sy0 + 1)) && !hit; yy++)
        for (let xx = Math.max(bb.x0, sx0); xx < Math.min(bb.x1, Math.max(sx1, sx0 + 1)); xx++)
          if (m0[yy * sw + xx]) { hit = 1; break; }
      if (hit) g[ty * gw + tx] = 1;
    }
  }
  const r = Math.max(1, Math.round(margin * pxPerMm));
  let d = dilate(g, gw, gh, r);
  // chân thẻ: cắt phần giãn dưới đường gấp, rồi thêm tab chữ nhật
  for (let y = foldRow; y < gh; y++) for (let x = 0; x < gw; x++) d[y * gw + x] = 0;
  const tabW = Math.max(16, Math.min(boxW, dw * 0.9));
  const tx0 = Math.round(((boxW - tabW) / 2) * pxPerMm), tx1 = Math.round(((boxW + tabW) / 2) * pxPerMm);
  const tabBottom = Math.round((boxH + tabH) * pxPerMm);
  for (let y = foldRow; y < Math.min(gh, tabBottom); y++) for (let x = tx0; x < tx1; x++) d[y * gw + x] = 1;
  const outline = traceOuter(d, gw, gh);
  if (!outline) return null;
  // đỉnh từ đường gấp trở xuống (tab) được ghim để tab và đường gấp vuông vắn
  const simp = simplifyClosed(outline, 0.9);
  const pts = chaikin(simp, 2, simp.map((q) => q[1] >= foldRow - 0.01));
  return {
    path: pathFrom(pts, pxPerMm),
    crop: { x: bb.x0, y: bb.y0, w: bw, h: bh },
    place: { x: dx, y: dy, w: dw, h: dh },
    tab: { x: tx0 / pxPerMm, y: boxH, w: (tx1 - tx0) / pxPerMm, h: tabH },
    size: { w: boxW, h: boxH + tabH },
  };
}

/** Chuyển ảnh màu sang nét (để bé tô): nét đậm của viền + cạnh màu. Trả RGBA mới nền trắng. */
export function lineArt(img, { dark = 95, edge = 38 } = {}) {
  const { data, width: w, height: h } = img;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3] / 255;
    lum[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * a + 255 * (1 - a);
  }
  const out = new Uint8ClampedArray(w * h * 4);
  const L = (x, y) => lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = -L(x - 1, y - 1) - 2 * L(x - 1, y) - L(x - 1, y + 1) + L(x + 1, y - 1) + 2 * L(x + 1, y) + L(x + 1, y + 1);
      const gy = -L(x - 1, y - 1) - 2 * L(x, y - 1) - L(x + 1, y - 1) + L(x - 1, y + 1) + 2 * L(x, y + 1) + L(x + 1, y + 1);
      const mag = Math.hypot(gx, gy) / 4;
      const ink = lum[y * w + x] < dark || mag > edge;
      const v = ink ? 40 : 255;
      const o = (y * w + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = v;
      out[o + 3] = 255;
    }
  return { data: out, width: w, height: h };
}

/** SVG (đơn vị mm, toạ độ trong thẻ) cho 1 sticker đã xử lý. */
export function stickerSvg(plan, href, { glue = false, tabText = 'Gấp đế', hatchId = 'hatch' } = {}) {
  const { path, place, tab } = plan;
  const id = 'c' + Math.abs(hash(path)).toString(36);
  const f = (n) => Math.round(n * 100) / 100;
  const tl = Math.min(3, tab.w / (tabText.length * 0.62));
  return (
    `<clipPath id="${id}"><path d="${path}"/></clipPath>` +
    `<path d="${path}" fill="#fff"/>` +
    `<image href="${href}" x="${f(place.x)}" y="${f(place.y)}" width="${f(place.w)}" height="${f(place.h)}" clip-path="url(#${id})" preserveAspectRatio="none"/>` +
    `<rect x="${f(tab.x)}" y="${f(tab.y)}" width="${f(tab.w)}" height="${f(tab.h)}" fill="#fff"/>` +
    (glue ? `<rect x="${f(tab.x)}" y="${f(tab.y)}" width="${f(tab.w)}" height="${f(tab.h)}" fill="url(#${hatchId})"/>` : '') +
    `<path d="M${f(tab.x)},${f(tab.y)} H${f(tab.x + tab.w)}" fill="none" stroke="#222" stroke-width=".3" stroke-dasharray="1.8 1.2"/>` +
    `<path d="${path}" fill="none" stroke="#222" stroke-width=".4" stroke-linejoin="round"/>` +
    `<rect x="${f(tab.x + tab.w / 2 - tabText.length * tl * 0.3)}" y="${f(tab.y + tab.h / 2 - 1.8)}" width="${f(tabText.length * tl * 0.6)}" height="3.6" rx=".8" fill="#fff" opacity=".9"/>` +
    `<text x="${f(tab.x + tab.w / 2)}" y="${f(tab.y + tab.h / 2 + 1)}" font-size="${f(tl)}" font-weight="700" fill="#555" text-anchor="middle" font-family="'Baloo 2','Nunito','Segoe UI',Arial,sans-serif">${tabText}</text>`
  );
}
function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

// ---------------------------------------------------------------- trình duyệt

export const QUOTA_NOTE = 'Hôm nay hết lượt vẽ hình AI, con dùng hình vẽ sẵn nhé';
const quota = { exhausted: false, noSession: false, note: QUOTA_NOTE, listeners: new Set(), newCount: 0 };
export const MAX_NEW_PER_PASS = 6;
export const onQuotaExhausted = (fn) => quota.listeners.add(fn);
export const aiExhausted = () => quota.exhausted;
export const aiNote = () => quota.note;
function markExhausted(note = QUOTA_NOTE) {
  if (quota.exhausted) return;
  quota.exhausted = true;
  quota.note = note;
  quota.listeners.forEach((fn) => fn());
}
export function markNoSession() {
  if (quota.noSession) return;
  quota.noSession = true;
  quota.note = NO_SESSION_NOTE;
  quota.listeners.forEach((fn) => fn());
}

/** Nhà cung cấp ảnh đã dùng trong phiên làm việc này (gemini/flux). */
const providers = new Set();
const providerListeners = new Set();
const usageListeners = new Set();
/** fn(provider, used, cap) khi một ảnh mới về (header x-quota-used). */
export const onUsage = (fn) => usageListeners.add(fn);
export const usedProviders = () => [...providers];
export const onProvider = (fn) => providerListeners.add(fn);
export function creditText(list = usedProviders()) {
  const names = [list.includes('gemini') && 'Gemini', list.includes('flux') && 'FLUX'].filter(Boolean);
  return names.length ? 'Hình vẽ bởi ' + names.join(' và ') : 'Hình vẽ sẵn';
}

export function stickerUrl(type, label, variant) {
  const q = new URLSearchParams({ type });
  if (label) q.set('label', label);
  if (variant) q.set('variant', variant);
  return '/api/img/sticker?' + q;
}

/** Tải ảnh từ API; trả {blob,isNew,provider} hoặc null (lỗi/hết lượt/chưa có phiên -> dùng hình SVG). */
export async function fetchBlob(url, retried = false) {
  if (quota.exhausted) return null;
  try {
    const res = await fetch(url);
    if (res.status === 401) {
      // ảnh chưa có trong kho: cần phiên Turnstile. Thử lại đúng 1 lần.
      if (retried || quota.noSession) return null;
      if (await ensureSession({ force: true })) return fetchBlob(url, true);
      markNoSession();
      return null;
    }
    if (res.status === 429) {
      const j = await res.json().catch(() => ({}));
      if (j.code === 4006 || j.code === 'daily-cap' || j.code === 'session-cap') markExhausted();
      return null;
    }
    if (!res.ok) return null;
    const provider = res.headers.get('x-provider') || '';
    if ((provider === 'gemini' || provider === 'flux') && !providers.has(provider)) {
      providers.add(provider);
      providerListeners.forEach((fn) => fn());
    }
    const qu = parseInt(res.headers.get('x-quota-used') || '', 10);
    if (Number.isFinite(qu)) usageListeners.forEach((fn) => fn(provider, qu, parseInt(res.headers.get('x-quota-cap') || '', 10)));
    return { blob: await res.blob(), isNew: res.headers.get('x-cache') === 'MISS', provider };
  } catch {
    return null;
  }
}

export async function fetchImage(url) {
  const r = await fetchBlob(url);
  if (!r) return null;
  try {
    return { bmp: await createImageBitmap(r.blob), isNew: r.isNew };
  } catch {
    return null;
  }
}

function readPixels(bmp, maxSide = 512) {
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return { id: ctx.getImageData(0, 0, c.width, c.height), canvas: c };
}

/** Dựng SVG thẻ sticker từ ảnh đã tải. outline = in nét để tô. */
export function buildStickerCard(bmp, spec, { outline = false, glue = false, tabText = 'Gấp đế' } = {}) {
  const { id, canvas } = readPixels(bmp);
  const plan = planSticker(id, spec);
  if (!plan) return null;
  const c = document.createElement('canvas');
  c.width = plan.crop.w;
  c.height = plan.crop.h;
  const ctx = c.getContext('2d');
  if (outline) {
    const la = lineArt({ data: id.data, width: id.width, height: id.height });
    const full = document.createElement('canvas');
    full.width = id.width;
    full.height = id.height;
    full.getContext('2d').putImageData(new ImageData(la.data, la.width, la.height), 0, 0);
    ctx.drawImage(full, plan.crop.x, plan.crop.y, plan.crop.w, plan.crop.h, 0, 0, c.width, c.height);
  } else {
    ctx.drawImage(canvas, plan.crop.x, plan.crop.y, plan.crop.w, plan.crop.h, 0, 0, c.width, c.height);
  }
  return stickerSvg(plan, c.toDataURL('image/png'), { glue, tabText });
}

/**
 * Thay các thẻ [data-stk] trong root bằng sticker AI (từng cái một, không chặn UI).
 * Trả Promise kết thúc khi xong; lỗi từng cái chỉ bỏ qua (giữ SVG).
 */
export async function upgradeStickers(root, { outline = false, concurrency = 2, mm = 3 } = {}) {
  const nodes = [...root.querySelectorAll('[data-stk]')];
  const cache = new Map(); // url -> Promise<{bmp,isNew}|null>
  let newCount = 0;
  let idx = 0;
  const worker = async () => {
    while (idx < nodes.length) {
      const g = nodes[idx++];
      if (!g.isConnected || quota.exhausted) continue;
      const url = stickerUrl(g.dataset.stk, g.dataset.label, g.dataset.variant);
      if (!cache.has(url)) {
        if (newCount >= MAX_NEW_PER_PASS) {
          // thử lấy ảnh đã cache: server vẫn có thể tạo mới nên chỉ gọi khi còn chỗ
          cache.set(url, Promise.resolve(null));
        } else {
          cache.set(url, fetchImage(url).then((r) => { if (r?.isNew) newCount++; return r; }));
        }
      }
      const r = await cache.get(url);
      if (!r || !g.isConnected) continue;
      try {
        const spec = { boxW: +g.dataset.bw, boxH: +g.dataset.bh, tabH: +g.dataset.tab, margin: 3, pxPerMm: mm };
        const svg = buildStickerCard(r.bmp, spec, { outline, glue: g.dataset.glue === '1', tabText: g.dataset.tabText || 'Gấp đế' });
        if (svg) {
          g.innerHTML = svg;
          g.setAttribute('data-stk-done', '1');
          g.removeAttribute('data-stk');
        }
      } catch (e) {
        console.warn('sticker fail', e);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
}
