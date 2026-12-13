// Bộ công cụ SVG dùng chung cho các chi tiết (đơn vị: mm).
export const f = (n) => Math.round(n * 100) / 100;
export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const FONT = "'Baloo 2','Nunito','Segoe UI',Arial,sans-serif";
export const INK = '#4a4a4a';
export const STROKE = `stroke="${INK}" stroke-width=".5" stroke-linejoin="round" stroke-linecap="round"`;
export const CUT = 'stroke="#222" stroke-width=".4" stroke-linejoin="round" stroke-linecap="round"';
export const FOLD = 'stroke="#222" stroke-width=".3" stroke-dasharray="1.8 1.2" fill="none"';

export const GROUND_COLORS = {
  grass: '#8fd16a', water: '#7cc8f0', sand: '#f3dca0', snow: '#eaf4fb',
  road: '#9aa3ad', space: '#2b2d5b', sea: '#5fb4e8',
};

/** Chế độ "in nét": mọi mảng màu thành trắng, giữ đường viền. */
export const paint = (o, c) => (o && o.outline ? '#fff' : c);

export function text(x, y, s, { size = 3.2, anchor = 'middle', weight = 700, fill = '#333', rotate = 0 } = {}) {
  const rot = rotate ? ` transform="rotate(${f(rotate)} ${f(x)} ${f(y)})"` : '';
  return `<text x="${f(x)}" y="${f(y)}" font-size="${f(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" font-family="${FONT}"${rot}>${esc(s)}</text>`;
}

export const circ = (cx, cy, r, fill, extra = '') =>
  `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" ${STROKE} ${extra}/>`;
export const ell = (cx, cy, rx, ry, fill, extra = '') =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" ${STROKE} ${extra}/>`;
export const rect = (x, y, w, h, fill, rx = 0, extra = '') =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" fill="${fill}" ${STROKE} ${extra}/>`;
export const path = (d, fill = 'none', extra = '') => `<path d="${d}" fill="${fill}" ${STROKE} ${extra}/>`;
export const polyg = (pts, fill, extra = '') =>
  `<polygon points="${pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="${fill}" ${STROKE} ${extra}/>`;
export const line = (x1, y1, x2, y2, stroke = INK, w = 0.5) =>
  `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`;

/** Nhóm các hình tròn dính nhau: chỉ giữ viền ngoài. */
export function blob(circles, fill) {
  const a = circles.map(([x, y, r]) => circ(x, y, r, fill)).join('');
  const b = circles
    .map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r - 0.25)}" fill="${fill}"/>`)
    .join('');
  return a + b;
}

/** Mặt cười dễ thương. */
export function face(cx, cy, r) {
  return (
    circ(cx - r * 0.38, cy - r * 0.05, r * 0.1, '#333', 'stroke="none"') +
    circ(cx + r * 0.38, cy - r * 0.05, r * 0.1, '#333', 'stroke="none"') +
    `<path d="M${f(cx - r * 0.3)},${f(cy + r * 0.25)} Q${f(cx)},${f(cy + r * 0.6)} ${f(cx + r * 0.3)},${f(cy + r * 0.25)}" fill="none" stroke="#333" stroke-width=".5" stroke-linecap="round"/>` +
    `<circle cx="${f(cx - r * 0.6)}" cy="${f(cy + r * 0.3)}" r="${f(r * 0.15)}" fill="#ff9aa8" opacity=".6"/>` +
    `<circle cx="${f(cx + r * 0.6)}" cy="${f(cy + r * 0.3)}" r="${f(r * 0.15)}" fill="#ff9aa8" opacity=".6"/>`
  );
}

export function wrapText(str, maxChars, maxLines = 3) {
  const words = String(str || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const head = lines.slice(0, maxLines - 1);
    head.push(lines.slice(maxLines - 1).join(' ').slice(0, maxChars - 1) + '…');
    return head;
  }
  return lines;
}

export const HATCH_DEFS =
  '<defs><pattern id="hatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
  '<line x1="0" y1="0" x2="0" y2="1.6" stroke="#9a9a9a" stroke-width=".22"/></pattern></defs>';

/** Thu phóng một chi tiết. */
export function scalePiece(p, s) {
  if (!s || s === 1) return p;
  return { ...p, w: f(p.w * s), h: f(p.h * s), svg: `<g transform="scale(${s})">${p.svg}</g>` };
}

/**
 * Trình dựng "net" (hình khai triển): khai báo các mặt (đa giác) + tab keo.
 * Cạnh chung giữa 2 mặt hoặc cạnh gắn tab => nét đứt (gấp), còn lại => nét liền (cắt).
 */
export class Net {
  constructor() {
    this.faces = [];
    this.tabs = [];
    this.extra = [];
  }
  face(pts, fill, deco = '') {
    this.faces.push({ pts, fill, deco });
    return this;
  }
  tab(a, b, depth, { label = 'Dán keo', inset, away } = {}) {
    this.tabs.push({ a, b, depth, label, inset, away });
    return this;
  }
  add(svg) {
    this.extra.push(svg);
    return this;
  }
  build() {
    const r1 = (v) => Math.round(v * 10) / 10;
    const key = (p, q) => {
      const A = `${r1(p[0])},${r1(p[1])}`;
      const B = `${r1(q[0])},${r1(q[1])}`;
      return A <= B ? `${A}|${B}` : `${B}|${A}`;
    };
    const edges = new Map();
    const allPts = [];
    for (const fc of this.faces) {
      fc.pts.forEach((p, i) => {
        const q = fc.pts[(i + 1) % fc.pts.length];
        allPts.push(p);
        const k = key(p, q);
        const e = edges.get(k);
        if (e) e.n++;
        else edges.set(k, { p, q, n: 1 });
      });
    }
    let tabFill = '';
    let tabCut = '';
    let tabText = '';
    for (const t of this.tabs) {
      const k = key(t.a, t.b);
      if (!edges.has(k)) edges.set(k, { p: t.a, q: t.b, n: 2 });
      else edges.get(k).n = 2;
      const dx = t.b[0] - t.a[0];
      const dy = t.b[1] - t.a[1];
      const len = Math.hypot(dx, dy);
      const u = [dx / len, dy / len];
      let n = [-u[1], u[0]];
      const mid = [(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2];
      if (t.away && (n[0] * (mid[0] - t.away[0]) + n[1] * (mid[1] - t.away[1])) < 0) n = [-n[0], -n[1]];
      else if (!t.away) {
        // mặc định: hướng ra ngoài so với trọng tâm của mọi mặt
        const c = centroid(this.faces.flatMap((x) => x.pts));
        if (n[0] * (mid[0] - c[0]) + n[1] * (mid[1] - c[1]) < 0) n = [-n[0], -n[1]];
      }
      const ins = Math.min(t.inset ?? t.depth * 0.6, len * 0.3);
      const p1 = [t.a[0] + n[0] * t.depth + u[0] * ins, t.a[1] + n[1] * t.depth + u[1] * ins];
      const p2 = [t.b[0] + n[0] * t.depth - u[0] * ins, t.b[1] + n[1] * t.depth - u[1] * ins];
      allPts.push(p1, p2, t.a, t.b);
      const d = `M${f(t.a[0])},${f(t.a[1])} L${f(p1[0])},${f(p1[1])} L${f(p2[0])},${f(p2[1])} L${f(t.b[0])},${f(t.b[1])}`;
      tabFill += `<path d="${d} Z" fill="#fff"/><path d="${d} Z" fill="url(#hatch)"/>`;
      tabCut += `<path d="${d}" fill="none" ${CUT}/>`;
      let ang = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
      if (ang > 90) ang -= 180;
      if (ang < -90) ang += 180;
      const size = Math.max(1.6, Math.min(2.6, (len * 0.8) / (t.label.length * 0.55), t.depth * 0.45));
      const tc = [mid[0] + (n[0] * t.depth) / 2, mid[1] + (n[1] * t.depth) / 2];
      tabText +=
        `<rect x="${f(tc[0] - (t.label.length * size * 0.28))}" y="${f(tc[1] - size * 0.7)}" width="${f(t.label.length * size * 0.56)}" height="${f(size * 1.15)}" rx=".6" fill="#fff" opacity=".85" transform="rotate(${f(ang)} ${f(tc[0])} ${f(tc[1])})"/>` +
        text(tc[0], tc[1] + size * 0.32, t.label, { size, rotate: ang, fill: '#444' });
    }
    const xs = allPts.map((p) => p[0]);
    const ys = allPts.map((p) => p[1]);
    const minx = Math.min(...xs) - 0.3;
    const miny = Math.min(...ys) - 0.3;
    const w = Math.max(...xs) + 0.3 - minx;
    const h = Math.max(...ys) + 0.3 - miny;
    let folds = '';
    let cuts = '';
    for (const e of edges.values()) {
      const ln = `<line x1="${f(e.p[0])}" y1="${f(e.p[1])}" x2="${f(e.q[0])}" y2="${f(e.q[1])}"`;
      if (e.n >= 2) folds += `${ln} ${FOLD}/>`;
      else cuts += `${ln} ${CUT} fill="none"/>`;
    }
    const fills = this.faces
      .map((fc) => `<polygon points="${fc.pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="${fc.fill}"/>`)
      .join('');
    const decos = this.faces.map((fc) => fc.deco).join('') + this.extra.join('');
    const svg = `<g transform="translate(${f(-minx)},${f(-miny)})">${tabFill}${fills}${decos}${folds}${cuts}${tabCut}${tabText}</g>`;
    return { w: f(w), h: f(h), svg };
  }
}

function centroid(pts) {
  const n = pts.length;
  return [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n];
}
