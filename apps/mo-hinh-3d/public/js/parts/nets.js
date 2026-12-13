// Dựng thẻ đứng (mẫu Dễ) và các hình khai triển (mẫu Khó). Đơn vị mm.
import { esc, f, paint, rect, circ, path, text, wrapText, Net, CUT, FOLD, GROUND_COLORS, STROKE } from './kit.js';
import { shade } from './art.js';

const CARD_BG = '#fffdf6';
export const TAB = 12;

/** Thẻ phẳng đứng: thẻ + tab "Gấp đế" ở dưới. */
export function standee(a, o, { tabText = 'Gấp đế', glue = false, sticker = null } = {}) {
  const { w, h } = a;
  const r = 3;
  const outline = `M${r},0 H${w - r} Q${w},0 ${w},${r} V${h + TAB} H0 V${r} Q0,0 ${r},0 Z`;
  const svg =
    `<path d="${outline}" fill="${paint(o, CARD_BG)}"/>` +
    a.svg +
    `<rect x="0" y="${h}" width="${w}" height="${TAB}" fill="#fff"/>` +
    (glue ? `<rect x="0" y="${h}" width="${w}" height="${TAB}" fill="url(#hatch)"/>` : '') +
    `<path d="M0,${h} H${w}" ${FOLD}/>` +
    `<path d="${outline}" fill="none" ${CUT}/>` +
    `<rect x="${f(w / 2 - tabText.length * 0.8)}" y="${h + TAB / 2 - 1.8}" width="${f(tabText.length * 1.6)}" height="3.6" rx=".8" fill="#fff" opacity=".9"/>` +
    text(w / 2, h + TAB / 2 + 1, tabText, { size: Math.min(3, w / (tabText.length * 0.62)), fill: '#555' });
  if (sticker) {
    // Client thay toàn bộ thẻ này bằng ảnh AI + đường cắt bám viền (public/js/sticker.js).
    const at = (k, v) => (v ? ` data-${k}="${esc(v)}"` : '');
    const wrap = `<g data-stk="${esc(sticker.type)}"${at('label', sticker.label)}${at('variant', sticker.variant)} data-bw="${f(w)}" data-bh="${f(h)}" data-tab="${TAB}" data-tab-text="${esc(tabText)}" data-glue="${glue ? 1 : 0}">`;
    return { w, h: h + TAB, svg: wrap + svg + '</g>', sticker };
  }
  return { w, h: h + TAB, svg };
}

/** Chân đế lăng trụ tam giác (dùng cho mẫu Khó). */
export function prismFoot(w, label = 'Chân đế 3D') {
  const n = new Net();
  const s = 10;
  for (let i = 0; i < 3; i++) n.face([[0, i * s], [w, i * s], [w, (i + 1) * s], [0, (i + 1) * s]], '#fff7e0');
  n.tab([0, 0], [w, 0], 7, { label: 'Dán keo', away: [w / 2, 15] });
  n.add(text(w / 2, 6.2, 'gấp thành ống tam giác', { size: Math.max(1.5, Math.min(2.4, w / 11)), fill: '#888' }));
  const p = n.build();
  return { ...p, title: label };
}

/** Hai mảnh cài rãnh chữ thập (cây, bụi, hành tinh). */
export function crossSlot(a, o, name) {
  const { w, h } = a;
  const sw = 1.6;
  const mk = (fromTop, tag) => {
    const sy = fromTop ? 0 : h / 2;
    const slot = `<rect x="${f(w / 2 - sw / 2)}" y="${f(sy)}" width="${sw}" height="${f(h / 2)}" fill="#fff" ${CUT}/>`;
    const cap = fromTop ? 'Mảnh A: cắt rãnh từ trên xuống' : 'Mảnh B: cắt rãnh từ dưới lên';
    return {
      w,
      h: h + 5,
      title: `${name} · ${tag}`,
      svg:
        `<rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${paint(o, CARD_BG)}" ${CUT}/>` +
        a.svg + slot +
        text(w / 2, h + 3.6, cap, { size: Math.min(2.4, w / (cap.length * 0.5)), weight: 600, fill: '#777' }),
    };
  };
  return [mk(true, 'A'), mk(false, 'B')];
}

function win(x, y, w, h, o) {
  return (
    rect(x, y, w, h, paint(o, '#bfe6f7'), 0.8) +
    `<path d="M${f(x + w / 2)},${f(y)} v${f(h)} M${f(x)},${f(y + h / 2)} h${f(w)}" stroke="#7a5230" stroke-width=".45" fill="none"/>`
  );
}

/** Nhà / trường: hộp có tường hồi + mái riêng. */
export function houseNets(o, { W, D, H, G, school = false, wallColor, roofColor }) {
  const wall = paint(o, wallColor);
  const x0 = 8;
  const yw = G;
  const xs = [x0, x0 + W, x0 + W + D, x0 + 2 * W + D, x0 + 2 * W + 2 * D];
  const n = new Net();
  const rectPts = (xa, xb) => [[xa, yw], [xb, yw], [xb, yw + H], [xa, yw + H]];
  const gable = (xa, xb) => [[xa, yw + H], [xa, yw], [(xa + xb) / 2, yw - G], [xb, yw], [xb, yw + H]];
  const ww = Math.min(8, W * 0.17);
  const wh = Math.min(9, H * 0.28);
  const door = (cx) =>
    school
      ? rect(cx - 6, yw + H - 15, 12, 15, paint(o, '#b8763e'), 0.8) + `<path d="M${cx},${yw + H - 15} V${yw + H}" stroke="#7a5230" stroke-width=".5"/>`
      : rect(cx - 4.5, yw + H - 14, 9, 14, paint(o, '#b8763e'), 0.8) + circ(cx + 2.4, yw + H - 7, 0.6, '#333', 'stroke="none"');
  const frontWins = school
    ? [0.12, 0.3, 0.7, 0.88].map((k) => win(xs[0] + W * k - ww / 2, yw + 6, ww * 0.9, wh, o)).join('')
    : [0.22, 0.78].map((k) => win(xs[0] + W * k - ww / 2, yw + 6, ww, wh, o)).join('');
  const frontDeco =
    frontWins + door(xs[0] + W / 2) + (school ? text(xs[0] + W / 2, yw + 3.6, 'TRƯỜNG', { size: 3, fill: '#a33' }) : '');
  const backDeco = [0.25, 0.75].map((k) => win(xs[2] + W * k - ww / 2, yw + 8, ww, wh, o)).join('');
  const sideDeco = (xa) => win(xa + D / 2 - ww / 2, yw + 8, ww, wh, o);
  n.face(rectPts(xs[0], xs[1]), wall, frontDeco);
  n.face(gable(xs[1], xs[2]), wall, sideDeco(xs[1]) + circ(xs[1] + D / 2, yw - G * 0.4, Math.min(3, G * 0.15), paint(o, '#bfe6f7')));
  n.face(rectPts(xs[2], xs[3]), wall, backDeco);
  n.face(gable(xs[3], xs[4]), wall, sideDeco(xs[3]));
  const mid = (xa, xb) => [(xa + xb) / 2, yw + H / 2];
  n.tab([xs[0], yw], [xs[0], yw + H], 7, { away: mid(xs[0], xs[1]), inset: 4 });
  for (let i = 0; i < 4; i++) {
    const xa = xs[i], xb = xs[i + 1];
    n.tab([xa, yw + H], [xb, yw + H], 8, { away: mid(xa, xb), inset: Math.min(6, (xb - xa) * 0.2) });
  }
  n.tab([xs[0], yw], [xs[1], yw], 7, { away: mid(xs[0], xs[1]), inset: 5 });
  n.tab([xs[2], yw], [xs[3], yw], 7, { away: mid(xs[2], xs[3]), inset: 5 });
  const body = n.build();

  const ov = 3;
  const L = W + 2 * ov;
  const S = Math.hypot(D / 2 + ov, G);
  const r = new Net();
  const rc = paint(o, roofColor);
  r.face([[0, 0], [L, 0], [L, S], [0, S]], rc);
  r.face([[0, S], [L, S], [L, 2 * S], [0, 2 * S]], rc === '#fff' ? '#fff' : shade(rc, -0.07));
  r.tab([0, 0], [L, 0], 7, { away: [L / 2, S], inset: 5 });
  r.tab([0, 2 * S], [L, 2 * S], 7, { away: [L / 2, S], inset: 5 });
  r.add(text(L / 2, S - 1.2, 'nếp gấp đỉnh mái', { size: 2.4, fill: '#fff', weight: 600 }));
  const roof = r.build();
  return [
    { ...body, title: school ? 'Thân trường' : 'Thân nhà' },
    { ...roof, title: school ? 'Mái trường' : 'Mái nhà' },
  ];
}

/** Kim tự tháp (núi) */
export function pyramidNet(o, { B, Hp, color }) {
  const s = Math.hypot(B / 2, Hp);
  const x0 = s, y0 = s, x1 = s + B, y1 = s + B, cx = s + B / 2, cy = s + B / 2;
  const c = paint(o, color);
  const cap = (apex, p, q) => {
    const k = 0.28;
    const a = [apex[0] + (p[0] - apex[0]) * k, apex[1] + (p[1] - apex[1]) * k];
    const b = [apex[0] + (q[0] - apex[0]) * k, apex[1] + (q[1] - apex[1]) * k];
    const m = [(a[0] + b[0]) / 2 + (apex[0] - cx) * -0.0, (a[1] + b[1]) / 2];
    const dn = [(apex[0] - m[0]) * 0.0, 0];
    return `<polygon points="${f(apex[0])},${f(apex[1])} ${f(a[0])},${f(a[1])} ${f(m[0] + dn[0])},${f(m[1] + dn[1])} ${f(b[0])},${f(b[1])}" fill="#fff" opacity=".95"/>`;
  };
  const n = new Net();
  const top = [cx, y0 - s], bot = [cx, y1 + s], lef = [x0 - s, cy], rig = [x1 + s, cy];
  n.face([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], paint(o, shade(color, -0.1)), text(cx, cy + 1, 'Đáy', { size: 4, fill: '#fff', weight: 600 }));
  n.face([[x0, y0], [x1, y0], top], c, cap(top, [x0, y0], [x1, y0]));
  n.face([[x1, y0], [x1, y1], rig], paint(o, shade(color, -0.06)), cap(rig, [x1, y0], [x1, y1]));
  n.face([[x1, y1], [x0, y1], bot], c, cap(bot, [x1, y1], [x0, y1]));
  n.face([[x0, y1], [x0, y0], lef], paint(o, shade(color, -0.06)), cap(lef, [x0, y1], [x0, y0]));
  const away = (p) => p;
  n.tab([x1, y0], top, 6, { away: [cx, y0 - s / 3], inset: 3 });
  n.tab([x1, y1], rig, 6, { away: [x1 + s / 3, cy], inset: 3 });
  n.tab([x0, y1], bot, 6, { away: [cx, y1 + s / 3], inset: 3 });
  n.tab([x0, y0], lef, 6, { away: [x0 - s / 3, cy], inset: 3 });
  void away;
  return { ...n.build(), title: 'Núi (hình chóp)' };
}

/** Hộp chữ nhật (xe, xe buýt, đèn giao thông) */
export function boxNet(o, { W, D, H, color, top, decoFront, decoSide, decoBack }) {
  const x0 = 8;
  const yw = D + 6;
  const xs = [x0, x0 + W, x0 + W + D, x0 + 2 * W + D, x0 + 2 * W + 2 * D];
  const c = paint(o, color);
  const n = new Net();
  const R = (xa, xb, ya, yb) => [[xa, ya], [xb, ya], [xb, yb], [xa, yb]];
  n.face(R(xs[0], xs[1], yw, yw + H), c, decoFront ? decoFront(xs[0], yw, W, H) : '');
  n.face(R(xs[1], xs[2], yw, yw + H), paint(o, shade(color, -0.07)), decoSide ? decoSide(xs[1], yw, D, H) : '');
  n.face(R(xs[2], xs[3], yw, yw + H), c, decoBack ? decoBack(xs[2], yw, W, H) : decoFront ? decoFront(xs[2], yw, W, H) : '');
  n.face(R(xs[3], xs[4], yw, yw + H), paint(o, shade(color, -0.07)), decoSide ? decoSide(xs[3], yw, D, H) : '');
  const tc = paint(o, top || shade(color, -0.12));
  n.face(R(xs[0], xs[1], yw - D, yw), tc);
  n.face(R(xs[0], xs[1], yw + H, yw + H + D), tc);
  n.tab([xs[0], yw], [xs[0], yw + H], 6, { away: [xs[1], yw + H / 2], inset: 3 });
  const tt = 6;
  n.tab([xs[0], yw - D], [xs[1], yw - D], tt, { away: [xs[0] + W / 2, yw], inset: 4 });
  n.tab([xs[0], yw - D], [xs[0], yw], tt, { away: [xs[1], yw - D / 2], inset: 3 });
  n.tab([xs[1], yw - D], [xs[1], yw], tt, { away: [xs[0], yw - D / 2], inset: 3 });
  n.tab([xs[0], yw + H + D], [xs[1], yw + H + D], tt, { away: [xs[0] + W / 2, yw], inset: 4 });
  n.tab([xs[0], yw + H], [xs[0], yw + H + D], tt, { away: [xs[1], yw + H + D / 2], inset: 3 });
  n.tab([xs[1], yw + H], [xs[1], yw + H + D], tt, { away: [xs[0], yw + H + D / 2], inset: 3 });
  return n.build();
}

/** Thẻ có tab keo (dùng cho mây gắn que kem...) */
export function cardWithTab(a, o, tabText) {
  return standee(a, o, { tabText, glue: true });
}

/** Chi tiết nằm phẳng trên đế: dán trực tiếp. */
export function flatGround(a, o, note = 'Dán lên đế') {
  return {
    w: a.w,
    h: a.h + 4,
    svg: `<g>${a.svg}</g>` + text(a.w / 2, a.h + 3.2, note, { size: 2.4, weight: 600, fill: '#777' }),
  };
}

/** Biển tên dạng lều. */
export function signCard(title, o) {
  const w = 96, h = 40, tab = 14;
  const lines = wrapText(String(title || '').toUpperCase(), 16, 3);
  const size = lines.length >= 3 ? 6.2 : lines.length === 2 ? 7.6 : 9;
  const cols = ['#1f4e9c', '#d62f2f', '#1f4e9c'];
  const startY = 4 + (lines.length === 1 ? 17 : lines.length === 2 ? 13 : 10);
  const outline = `M3,0 H${w - 3} Q${w},0 ${w},3 V${h + tab} H0 V3 Q0,0 3,0 Z`;
  const svg =
    `<path d="${outline}" fill="#fff"/>` +
    lines.map((l, i) => text(w / 2, startY + i * (size * 1.05), l, { size, fill: cols[i % 3], weight: 800 })).join('') +
    text(w - 8, h - 3.5, 'Lớp: ........', { size: 4.4, anchor: 'end', fill: '#d62f2f' }) +
    `<rect x="0" y="${h}" width="${w}" height="${tab}" fill="#fff"/><rect x="0" y="${h}" width="${w}" height="${tab}" fill="url(#hatch)"/>` +
    `<path d="M0,${h} H${w}" ${FOLD}/><path d="${outline}" fill="none" ${CUT}/>` +
    `<rect x="${w / 2 - 16}" y="${h + tab / 2 - 2.2}" width="32" height="4.4" rx="1" fill="#fff" opacity=".9"/>` +
    text(w / 2, h + tab / 2 + 1.1, 'Gấp đế dán', { size: 3.2, fill: '#555' });
  return { w, h: h + tab, svg, title: 'Biển tên' };
}

/** Đế mô hình, có vị trí dán dự kiến. slots: [{label,x,y,w,h}] (mm, tâm x,y). */
export function basePiece(o, { ground = 'grass', slots = [], h = 100 }) {
  const w = 190;
  const gc = GROUND_COLORS[ground] || GROUND_COLORS.grass;
  let deco = '';
  const seed = (i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
  const dark = ground === 'space';
  if (ground === 'grass') {
    for (let i = 0; i < 9; i++) {
      const x = 8 + seed(i + 1) * (w - 16), y = 8 + seed(i + 30) * (h - 16);
      deco += `<path d="M${f(x)},${f(y)} q-1,-4 -3,-5 M${f(x)},${f(y)} q0,-5 0,-6 M${f(x)},${f(y)} q1,-4 3,-5" fill="none" stroke="#4aa84a" stroke-width=".7" stroke-linecap="round"/>`;
    }
  } else if (ground === 'water' || ground === 'sea') {
    for (let i = 0; i < 12; i++) {
      const x = 8 + seed(i + 2) * (w - 24), y = 8 + seed(i + 40) * (h - 16);
      deco += `<path d="M${f(x)},${f(y)} q2,-2 4,0 t4,0 t4,0" fill="none" stroke="#fff" stroke-width=".7" opacity=".8"/>`;
    }
  } else if (ground === 'sand') {
    for (let i = 0; i < 25; i++) deco += `<circle cx="${f(5 + seed(i + 3) * (w - 10))}" cy="${f(5 + seed(i + 60) * (h - 10))}" r=".6" fill="#d8b66a"/>`;
  } else if (ground === 'snow') {
    for (let i = 0; i < 20; i++) deco += `<circle cx="${f(5 + seed(i + 5) * (w - 10))}" cy="${f(5 + seed(i + 70) * (h - 10))}" r="1" fill="#cfe3f2"/>`;
  } else if (ground === 'road') {
    deco += `<path d="M4,${h / 2} H${w - 4}" stroke="#fff" stroke-width="1.2" stroke-dasharray="8 5"/>`;
  } else if (dark) {
    for (let i = 0; i < 30; i++) deco += `<circle cx="${f(5 + seed(i + 7) * (w - 10))}" cy="${f(5 + seed(i + 90) * (h - 10))}" r="${0.4 + seed(i) * 0.6}" fill="#fff"/>`;
  }
  const sl = slots
    .map((s) => {
      const lines = wrapText('Vị trí dán ' + s.label, 12, 2);
      return (
        `<rect x="${f(s.x - s.w / 2)}" y="${f(s.y - s.h / 2)}" width="${f(s.w)}" height="${f(s.h)}" rx="2.5" fill="#fff" fill-opacity=".45" stroke="${dark ? '#fff' : '#333'}" stroke-width=".3" stroke-dasharray="1.8 1.2"/>` +
        lines.map((l, i) => text(s.x, s.y + 0.9 + (i - (lines.length - 1) / 2) * 3, l, { size: 2.4, weight: 600, fill: dark ? '#fff' : '#444' })).join('')
      );
    })
    .join('');
  return {
    w,
    h,
    title: 'Đế mô hình',
    svg: `<rect x="0" y="0" width="${w}" height="${h}" fill="${paint(o, gc)}" ${CUT}/>` + deco + sl,
  };
}

/** Phông nền (mẫu Khó): dán/gấp ở phía sau đế. */
export function backdropPiece(o, { sky = 'day', ground = 'grass' }) {
  const w = 190, h = 55, tab = 12;
  const bg = { day: '#c6e9ff', rain: '#c9d3dc', night: '#232c5c', none: ground === 'sea' || ground === 'water' ? '#d9f0fb' : '#eef7ff' }[sky] || '#c6e9ff';
  let deco = '';
  if (sky === 'night') {
    for (let i = 0; i < 26; i++) deco += `<circle cx="${f(((i * 53) % 180) + 5)}" cy="${f(((i * 37) % 48) + 3)}" r="${0.5 + (i % 3) * 0.3}" fill="#fff"/>`;
  } else {
    const cl = (x, y) => `<g transform="translate(${x},${y})" fill="${paint(o, sky === 'rain' ? '#9aa8b8' : '#fff')}" stroke="${'#8aa'}" stroke-width=".3"><circle cx="6" cy="8" r="5"/><circle cx="13" cy="5" r="6.5"/><circle cx="21" cy="8" r="5"/><rect x="6" y="8" width="15" height="5" stroke="none"/></g>`;
    deco += cl(15, 6) + cl(80, 12) + cl(140, 5);
    if (sky === 'rain') for (let i = 0; i < 40; i++) deco += `<path d="M${f(((i * 47) % 180) + 4)},${f(((i * 29) % 30) + 18)} l-1,3" stroke="#5a8fc0" stroke-width=".5" stroke-linecap="round"/>`;
    if (sky === 'day') deco += `<circle cx="172" cy="14" r="7" fill="${paint(o, '#ffd84d')}" stroke="#f5a623" stroke-width=".4"/>`;
  }
  const outline = `M0,0 H${w} V${h + tab} H0 Z`;
  return {
    w,
    h: h + tab,
    title: 'Phông nền',
    svg:
      `<rect x="0" y="0" width="${w}" height="${h + tab}" fill="${paint(o, bg)}"/>` + deco +
      `<rect x="0" y="${h}" width="${w}" height="${tab}" fill="#fff"/><rect x="0" y="${h}" width="${w}" height="${tab}" fill="url(#hatch)"/>` +
      `<path d="M0,${h} H${w}" ${FOLD}/><path d="${outline}" fill="none" ${CUT}/>` +
      `<rect x="${w / 2 - 20}" y="${h + tab / 2 - 2.2}" width="40" height="4.4" rx="1" fill="#fff" opacity=".9"/>` +
      text(w / 2, h + tab / 2 + 1.1, 'Gấp đế dán sau mép đế', { size: 3.2, fill: '#555' }),
  };
}

export { STROKE };
