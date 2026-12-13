// Hình vẽ dễ thương (pastel, nét tròn) cho từng loại chi tiết. Mỗi hàm: (o) => {w,h,svg}
import { f, paint, circ, ell, rect, path, polyg, line, blob, face, text, wrapText, STROKE, INK, GROUND_COLORS } from './kit.js';

export function tree(o) {
  const g = paint(o, o.color || '#6cc36a');
  const svg =
    path('M16,51 L17.2,28 L20.8,28 L22,51 Z', paint(o, '#b57a45')) +
    blob([[19, 15, 12], [10, 22, 9], [28, 22, 9], [19, 27, 9.5]], g) +
    path('M19,36 L19,27 M19,31 L14,26 M19,31 L24,26', 'none', 'stroke="#8a5a2f" stroke-width=".6"');
  return { w: 38, h: 52, svg };
}

export function flower(o) {
  const pc = paint(o, o.color || '#ff7aa2');
  let petals = '';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    petals += circ(11 + Math.cos(a) * 4.6, 10 + Math.sin(a) * 4.6, 3.8, pc);
  }
  const svg =
    path('M11,33 C10,26 12,20 11,15', 'none', 'stroke="#4aa84a" stroke-width="1.2"') +
    path('M11,27 C6,26 5,22 6,20 C10,20 11,24 11,27 Z', paint(o, '#7fd36f')) +
    path('M11,24 C16,23 17,19 16,17 C12,17 11,21 11,24 Z', paint(o, '#7fd36f')) +
    petals +
    circ(11, 10, 3.2, paint(o, '#ffd84d'));
  return { w: 22, h: 34, svg };
}

export function person(o) {
  const ad = o.variant !== 'child';
  const W = ad ? 30 : 24;
  const H = ad ? 62 : 48;
  const cx = W / 2;
  const hr = W * 0.27;
  const top = paint(o, o.color || (ad ? '#f48fb1' : '#64b5f6'));
  const pants = paint(o, ad ? '#d65fa0' : '#3f7fd8');
  const skin = paint(o, '#ffdcc0');
  const hair = paint(o, '#5a3b2a');
  const neckY = hr * 2 + 2.5;
  const bodyB = H * (ad ? 0.6 : 0.62);
  const legB = H - 3.5;
  let svg = '';
  svg += rect(cx - W * 0.2, bodyB - 2, W * 0.15, legB - bodyB + 2, pants, 1.5);
  svg += rect(cx + W * 0.05, bodyB - 2, W * 0.15, legB - bodyB + 2, pants, 1.5);
  svg += ell(cx - W * 0.14, legB + 1.2, W * 0.12, 1.8, paint(o, '#b4506f'));
  svg += ell(cx + W * 0.14, legB + 1.2, W * 0.12, 1.8, paint(o, '#b4506f'));
  // tay
  svg += path(`M${f(cx - W * 0.27)},${f(neckY + 3)} L${f(cx - W * 0.42)},${f(bodyB - 3)}`, 'none', `stroke="${top === '#fff' ? INK : top}" stroke-width="3.2"`);
  svg += path(`M${f(cx + W * 0.27)},${f(neckY + 3)} L${f(cx + W * 0.44)},${f(bodyB - 7)}`, 'none', `stroke="${top === '#fff' ? INK : top}" stroke-width="3.2"`);
  svg += circ(cx - W * 0.42, bodyB - 2.2, 1.6, skin);
  svg += circ(cx + W * 0.44, bodyB - 7.6, 1.6, skin);
  svg += path(
    `M${f(cx - W * 0.28)},${f(neckY)} H${f(cx + W * 0.28)} L${f(cx + W * 0.24)},${f(bodyB)} H${f(cx - W * 0.24)} Z`,
    top,
  );
  if (ad) svg += path(`M${f(cx - W * 0.24)},${f(bodyB)} H${f(cx + W * 0.24)}`, 'none', `stroke="${pants}" stroke-width="1"`);
  // đầu
  if (ad) svg += circ(cx - hr * 0.2, 2.2, hr * 0.5, hair);
  svg += circ(cx, hr + 2.2, hr, skin);
  svg += path(
    `M${f(cx - hr)},${f(hr + 2)} C${f(cx - hr)},${f(2.2 - 0.5)} ${f(cx + hr)},${f(2.2 - 0.5)} ${f(cx + hr)},${f(hr + 2)} C${f(cx + hr * 0.5)},${f(hr * 0.6)} ${f(cx - hr * 0.4)},${f(hr * 0.5)} ${f(cx - hr)},${f(hr + 2)} Z`,
    hair,
  );
  svg += face(cx, hr + 3.6, hr * 0.8);
  return { w: W, h: H, svg };
}

function cat(o) {
  const c = paint(o, o.color || '#ffc58a');
  const svg =
    path('M30,24 C38,22 40,12 35,8', 'none', `stroke="${c === '#fff' ? INK : c}" stroke-width="3.5"`) +
    ell(21, 24, 13, 8, c) +
    rect(11, 26, 4, 7, c, 2) + rect(25, 26, 4, 7, c, 2) +
    polyg([[8, 12], [9, 2], [15, 8]], c) + polyg([[26, 12], [25, 2], [19, 8]], c) +
    circ(17, 14, 8.5, c) + face(17, 14.5, 8) +
    path('M17,15.5 v1.5', 'none', 'stroke="#d66" stroke-width=".7"');
  return { w: 40, h: 34, svg };
}
function dog(o) {
  const c = paint(o, o.color || '#d9a066');
  const svg =
    path('M31,22 C36,20 38,16 37,12', 'none', `stroke="${c === '#fff' ? INK : c}" stroke-width="3"`) +
    ell(20, 24, 13, 8, c) +
    rect(10, 26, 4, 7, c, 2) + rect(25, 26, 4, 7, c, 2) +
    ell(8, 12, 3.2, 6.5, paint(o, '#a8703a'), 'transform="rotate(15 8 12)"') +
    ell(26, 12, 3.2, 6.5, paint(o, '#a8703a'), 'transform="rotate(-15 26 12)"') +
    circ(17, 13, 8.5, c) + ell(17, 17, 4.5, 3.2, paint(o, '#fff0d8')) + face(17, 13, 7.5) +
    circ(17, 15.5, 1.3, '#333', 'stroke="none"');
  return { w: 40, h: 34, svg };
}
function bird(o) {
  const c = paint(o, o.color || '#74c0f4');
  const svg =
    path('M10,22 L2,26 L9,18 Z', c) +
    ell(18, 17, 12, 9.5, c) +
    ell(16, 19, 6, 4.5, paint(o, '#a9dcfa')) +
    polyg([[29, 14], [34, 16], [29, 18]], paint(o, '#ffb84d')) +
    circ(24, 13.5, 1.1, '#333', 'stroke="none"') +
    path('M15,27 v3 M20,27 v3', 'none', 'stroke="#e08a2e" stroke-width=".8"');
  return { w: 36, h: 31, svg };
}
function fish(o) {
  const c = paint(o, o.color || '#ff9f68');
  const svg =
    polyg([[28, 13], [38, 4], [38, 22]], c) +
    ell(16, 13, 14, 9.5, c) +
    path('M12,5 Q10,13 12,21 M18,4 Q16,13 18,22', 'none', 'stroke="#fff" stroke-width="1.3" opacity=".7"') +
    circ(7, 11, 1.5, '#fff') + circ(6.6, 11, .8, '#333', 'stroke="none"') +
    path('M3,15 Q5,17 7,16', 'none', 'stroke="#333" stroke-width=".5"');
  return { w: 40, h: 26, svg };
}
function chicken(o) {
  const c = paint(o, o.color || '#fff6d6');
  const svg =
    path('M8,18 L2,10 L10,14 M8,22 L1,19 L9,19', c) +
    ell(18, 23, 12, 9.5, c) +
    ell(17, 25, 6, 4.5, paint(o, '#ffe9a0')) +
    circ(26, 12, 6.5, c) +
    path('M23,6 q1,-4 3,-1 q1,-4 3,0 q1,2 -1,4 z', paint(o, '#ee5555')) +
    polyg([[31, 12], [35, 13.5], [31, 15]], paint(o, '#ffb84d')) +
    circ(27.5, 11, 1, '#333', 'stroke="none"') +
    path('M16,32 v3 M21,32 v3', 'none', 'stroke="#e08a2e" stroke-width=".8"');
  return { w: 36, h: 36, svg };
}
export function animal(o) {
  const v = { cat, dog, bird, fish, chicken }[o.variant] || cat;
  return v(o);
}

export function house(o) {
  const wall = paint(o, o.color || '#f9d949');
  const svg =
    rect(6, 22, 38, 26, wall, 1) +
    polyg([[2, 24], [25, 4], [48, 24]], paint(o, '#e8574f')) +
    rect(10, 28, 8, 8, paint(o, '#bfe6f7'), 1) + path('M14,28 v8 M10,32 h8', 'none', 'stroke="#7a5230" stroke-width=".5"') +
    rect(32, 28, 8, 8, paint(o, '#bfe6f7'), 1) + path('M36,28 v8 M32,32 h8', 'none', 'stroke="#7a5230" stroke-width=".5"') +
    rect(21, 35, 8, 13, paint(o, '#b8763e'), 1) + circ(27, 42, .7, '#333', 'stroke="none"');
  return { w: 50, h: 50, svg };
}
/** Nhà 3D (chỉ dùng cho ảnh xem trước mẫu Khó). */
export function houseHard(o) {
  const wall = o.color || '#f9d949';
  const dark = shade(wall, -0.18);
  const svg =
    polyg([[42, 22], [62, 16], [62, 42], [42, 48]], dark) +
    rect(4, 22, 38, 26, wall, 0) +
    polyg([[4, 22], [23, 6], [42, 22]], wall) +
    polyg([[23, 6], [42, 22], [62, 16], [43, 0]], '#e8574f') +
    polyg([[23, 6], [4, 22], [1, 24], [20, 7]], '#c9433d', 'stroke="none"') +
    rect(10, 28, 8, 8, '#bfe6f7', 1) + path('M14,28 v8 M10,32 h8', 'none', 'stroke="#7a5230" stroke-width=".5"') +
    rect(24, 33, 9, 15, '#b8763e', 1) + circ(31, 41, .7, '#333', 'stroke="none"') +
    rect(48, 28, 8, 8, '#bfe6f7', 0);
  return { w: 66, h: 50, svg };
}

export function school(o) {
  const wall = paint(o, o.color || '#ffcf70');
  let win = '';
  for (const x of [8, 16, 38, 46]) win += rect(x, 27, 5.5, 6, paint(o, '#bfe6f7'), 1) + rect(x, 37, 5.5, 6, paint(o, '#bfe6f7'), 1);
  const svg =
    rect(4, 22, 54, 28, wall, 1) +
    rect(22, 14, 18, 36, paint(o, '#ffe2a0'), 1) +
    polyg([[19, 15], [31, 6], [43, 15]], paint(o, '#e8574f')) +
    path('M31,6 V-0', 'none', 'stroke="#777" stroke-width=".6"') +
    polyg([[31, 0.2], [38, 2.2], [31, 4.2]], paint(o, '#ff5a5a')) +
    win +
    rect(27, 38, 8, 12, paint(o, '#b8763e'), 1) +
    text(31, 22.6, 'TRƯỜNG', { size: 3, fill: '#a33' });
  return { w: 62, h: 52, svg };
}

export function mountain(o) {
  const svg =
    polyg([[2, 41], [18, 12], [34, 41]], paint(o, '#9ccfa4')) +
    polyg([[16, 41], [36, 4], [56, 41]], paint(o, '#7fb88a')) +
    polyg([[36, 4], [30.5, 14.5], [33.5, 12.5], [36, 16], [38.5, 12.5], [41.5, 14.5]], '#fff') +
    polyg([[18, 12], [14.5, 18.5], [18, 16.5], [21, 19]], '#fff');
  return { w: 58, h: 42, svg };
}
export function mountainHard(o) {
  const svg =
    polyg([[2, 40], [28, 2], [30, 43]], '#9ccfa4') +
    polyg([[28, 2], [30, 43], [56, 36]], '#6fa87b') +
    polyg([[28, 2], [22, 12], [27, 10], [30, 14], [35, 9], [38, 13]], '#fff', 'stroke="none"');
  return { w: 58, h: 44, svg };
}

export function cloud(o) {
  const svg =
    blob([[12, 16, 8], [22, 11, 9.5], [33, 15, 8.5], [22, 18, 9]], paint(o, o.color || '#e3f2ff')) +
    face(22, 17, 6);
  return { w: 44, h: 26, svg };
}

export function sun(o) {
  let rays = '';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    rays += line(15 + Math.cos(a) * 10.5, 15 + Math.sin(a) * 10.5, 15 + Math.cos(a) * 14, 15 + Math.sin(a) * 14, '#f5a623', 1.4);
  }
  return { w: 30, h: 30, svg: rays + circ(15, 15, 9, paint(o, o.color || '#ffd84d')) + face(15, 15.5, 7) };
}
export function moon(o) {
  return {
    w: 26,
    h: 30,
    svg: path('M19,3 C8,3 3,10 3,16 C3,24 10,28 19,27 C12,24 10,18 12,12 C13,8 15,5 19,3 Z', paint(o, '#ffe08a')) + face(9, 17, 3.5),
  };
}
export function star(o) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 6 : 13;
    pts.push([14 + Math.cos(a) * r, 14.5 + Math.sin(a) * r]);
  }
  return { w: 28, h: 28, svg: polyg(pts, paint(o, o.color || '#ffd84d')) + face(14, 15, 5) };
}
export function planet(o) {
  const c = paint(o, o.color || '#ffb86c');
  const svg =
    path('M3,22 A16,5 -20 1 1 31,12', 'none', 'stroke="#c78a4a" stroke-width="1.6"') +
    circ(17, 17, 10, c) +
    path('M8,13 Q17,16 26,13 M8,20 Q17,23 26,20', 'none', 'stroke="#fff" stroke-width="1.2" opacity=".6"') +
    path('M3,22 A16,5 -20 0 0 31,12', 'none', 'stroke="#c78a4a" stroke-width="1.6"');
  return { w: 34, h: 34, svg };
}

export function raindrop(o) {
  return {
    w: 14,
    h: 20,
    svg: path('M7,2 C7,2 1.5,9 1.5,13 A5.5,5.5 0 0 0 12.5,13 C12.5,9 7,2 7,2 Z', paint(o, '#7cc8f0')) + path('M4.5,13 Q4.5,15.5 7,16', 'none', 'stroke="#fff" stroke-width=".8"'),
  };
}
export function rain(o) {
  let d = '';
  for (const [x, y] of [[8, 22], [16, 28], [24, 22], [32, 28], [12, 32], [28, 33]])
    d += path(`M${x},${y} q-2,3 0,4.5 q2,-1.5 0,-4.5 z`, paint(o, '#7cc8f0'));
  return { w: 40, h: 38, svg: blob([[10, 12, 7], [20, 8, 8.5], [30, 12, 7], [20, 14, 8]], paint(o, '#b9c7d6')) + d };
}

export function arrow(o) {
  const label = o.label && o.label !== 'Mũi tên' ? o.label : '';
  const svg =
    path('M2,12 C10,0 28,0 34,10 L31,12 L40,16 L38,6 L35,8 C28,-4 8,-4 2,12 Z', paint(o, o.color || '#ffa64d')) +
    (label ? text(22, 25, label, { size: 3.4, fill: '#a64b00' }) : '');
  return { w: 44, h: 28, svg };
}

export function car(o) {
  const c = paint(o, o.color || '#ef6c6c');
  const svg =
    rect(2, 12, 46, 11, c, 3) +
    path('M11,12 L16,3 H34 L40,12 Z', c) +
    path('M14,11 L18,5 H25 V11 Z M27,11 V5 H33 L37,11 Z', paint(o, '#cfeeff')) +
    circ(13, 23, 4.2, paint(o, '#555')) + circ(13, 23, 1.6, '#ddd') +
    circ(37, 23, 4.2, paint(o, '#555')) + circ(37, 23, 1.6, '#ddd') +
    circ(46, 16, 1.2, paint(o, '#ffe27a'));
  return { w: 50, h: 28, svg };
}
export function bus(o) {
  const c = paint(o, o.color || '#ffcf3f');
  let w = '';
  for (let i = 0; i < 4; i++) w += rect(5 + i * 10.5, 7, 8, 8, paint(o, '#cfeeff'), 1);
  const svg =
    rect(2, 3, 60, 22, c, 4) + w +
    rect(48, 7, 10, 15, paint(o, '#cfeeff'), 1) +
    path('M2,19 H62', 'none', 'stroke="#c28a00" stroke-width=".6"') +
    circ(15, 26, 4.2, paint(o, '#555')) + circ(15, 26, 1.6, '#ddd') +
    circ(49, 26, 4.2, paint(o, '#555')) + circ(49, 26, 1.6, '#ddd');
  return { w: 64, h: 32, svg };
}
export function boat(o) {
  const svg =
    path('M25,2 V26', 'none', 'stroke="#8a5a2f" stroke-width="1"') +
    polyg([[26,3],[26,22],[43,22]], paint(o, '#fff')) +
    polyg([[24,6],[24,22],[9,22]], paint(o, '#ff8a8a')) +
    path('M3,25 H47 L41,34 H9 Z', paint(o, o.color || '#ff9f68')) +
    path('M2,35 q3,-2 6,0 t6,0 t6,0 t6,0 t6,0 t6,0 t6,0 t6,0', 'none', 'stroke="#5fb4e8" stroke-width="1"');
  return { w: 50, h: 38, svg };
}
export function traffic_light(o) {
  const svg =
    rect(7, 30, 4, 16, paint(o, '#777')) +
    rect(2, 0, 14, 33, paint(o, '#555'), 3) +
    circ(9, 6, 3.6, paint(o, '#ff5a5a')) + circ(9, 16.5, 3.6, paint(o, '#ffd84d')) + circ(9, 27, 3.6, paint(o, '#5fd068'));
  return { w: 18, h: 46, svg };
}
export function fence(o) {
  let p = '';
  for (let i = 0; i < 6; i++) p += polyg([[1 + i * 9, 24], [1 + i * 9, 6], [5.5 + i * 9, 1], [10 + i * 9, 6], [10 + i * 9, 24]], paint(o, '#f0cf98'));
  return { w: 56, h: 24, svg: p + path('M0,10 H56 M0,18 H56', 'none', 'stroke="#b88a4a" stroke-width="1.2"') };
}
export function bush(o) {
  return { w: 34, h: 22, svg: blob([[9, 14, 7], [18, 10, 8.5], [27, 14, 7], [18, 15, 8]], paint(o, o.color || '#57b560')) +
    circ(12, 12, 1, '#ff7a8a', 'stroke="none"') + circ(24, 11, 1, '#ff7a8a', 'stroke="none"') };
}
export function coral(o) {
  const c = paint(o, o.color || '#ff8fa3');
  return {
    w: 28,
    h: 36,
    svg: path('M14,35 V20 M14,26 L6,16 V8 M14,22 L22,12 V5 M6,16 L2,12 M22,12 L26,9', 'none', `stroke="${c === '#fff' ? INK : c}" stroke-width="3.4"`) +
      circ(6, 7, 2.4, c) + circ(22, 4, 2.4, c) + circ(14, 17, 2.2, c) + circ(2, 11, 2, c) + circ(26, 8, 2, c) + circ(14, 33, 4, c),
  };
}
export function seaweed(o) {
  const c = paint(o, o.color || '#4cc27a');
  return {
    w: 20,
    h: 44,
    svg: path('M10,43 C2,36 18,30 10,22 C2,14 16,8 9,1', 'none', `stroke="${c === '#fff' ? INK : c}" stroke-width="4.5"`) +
      path('M10,43 C2,36 18,30 10,22 C2,14 16,8 9,1', 'none', 'stroke="#fff" stroke-width=".7" opacity=".5"'),
  };
}
export function custom(o) {
  const lines = wrapText(o.label || '', 14, 2);
  const svg =
    rect(3, 3, 38, 26, paint(o, '#fff'), 3, 'stroke-dasharray="1.5 1.2"') +
    text(22, 18, '?', { size: 9, fill: '#c9c9c9' }) +
    text(22, 35.5, 'Con tự vẽ:', { size: 3.2, fill: '#a33' }) +
    lines.map((l, i) => text(22, 40 + i * 3.6, l, { size: 3.2 })).join('');
  return { w: 44, h: 46, svg };
}

// Các chi tiết nằm phẳng trên đế
export function river(o) {
  const c = paint(o, '#7cc8f0');
  const svg =
    path('M0,6 C20,-4 30,16 50,8 S80,-2 100,8 S130,16 150,4 L150,20 C130,30 120,12 100,22 S70,14 50,24 S20,12 0,22 Z', c) +
    path('M12,13 q3,-2 6,0 M60,15 q3,-2 6,0 M108,12 q3,-2 6,0', 'none', 'stroke="#fff" stroke-width=".7"');
  return { w: 150, h: 28, svg };
}
export function lake(o) {
  return { w: 60, h: 36, svg: ell(30, 18, 28, 16, paint(o, '#7cc8f0')) + path('M14,16 q3,-2 6,0 M30,24 q3,-2 6,0 M38,12 q3,-2 6,0', 'none', 'stroke="#fff" stroke-width=".8"') };
}
export function road(o) {
  return {
    w: 110,
    h: 20,
    svg: rect(0, 0, 110, 20, paint(o, '#8d949e'), 2) + path('M4,10 H106', 'none', 'stroke="#fff" stroke-width="1.2" stroke-dasharray="6 4"'),
  };
}

export const ART = {
  tree, flower, person, animal, house, school, mountain, cloud, sun, moon, raindrop, rain, arrow, car, bus, boat,
  traffic_light, fence, bush, planet, star, coral, seaweed, custom, river, lake, road,
};

export function shade(hex, amt) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
  const r = ch(n >> 16), g = ch((n >> 8) & 255), b = ch(n & 255);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}
export { GROUND_COLORS, STROKE };
