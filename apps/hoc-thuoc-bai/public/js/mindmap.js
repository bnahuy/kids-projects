// Sơ đồ tư duy vẽ bằng SVG ngay trên máy (không nạp thư viện ngoài, không gọi AI).
// Gốc ở giữa, các nhánh chia hai bên, mỗi nhánh một màu; bấm nhánh để ẩn/hiện nhánh con.
import { esc } from './util.js';

export const PALETTE = ['#ff7043', '#29b6f6', '#66bb6a', '#ab47bc', '#ffca28', '#ec407a', '#26a69a', '#7e57c2'];
const COL = 200, GAP = 12, LINE = 19, PAD = 10;
const WIDTH = [190, 160, 150, 140];
const CHARS = [16, 15, 15, 14];

/** Ngắt chữ thành nhiều dòng theo từ, tối đa `maxLines` dòng (dòng cuối có "…" nếu bị cắt). */
export function wrapText(text, max = 15, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (Array.from(next).length <= max || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  return lines.length ? lines : [''];
}

/**
 * Tính vị trí các ô. collapsed: Set id nhánh đang thu gọn.
 * Trả về {nodes, edges, box}. id: "r", "0", "0.1", "0.1.2"…
 */
export function layoutMindmap(m, collapsed = new Set()) {
  const nodes = [], edges = [];
  const kids = (n) => (Array.isArray(n?.children) ? n.children.filter((c) => c && String(c.text || '').trim()) : []);
  const label = (n) => `${n.emoji ? n.emoji + ' ' : ''}${n.text || ''}`.trim();
  const mk = (n, id, depth, side, color) => {
    const d = Math.min(depth, 3);
    const lines = wrapText(depth === 0 ? n.root : label(n), CHARS[d], depth === 0 ? 3 : 4);
    return { id, depth, side, color, lines, w: WIDTH[d], h: lines.length * LINE + PAD * 2, kids: kids(n), collapsed: collapsed.has(id) };
  };
  const span = (node) => {
    const open = node.collapsed ? [] : node.kids;
    if (!open.length) return node.h + GAP;
    node._ch = open.map((c, i) => mk(c, `${node.id === 'r' ? '' : node.id + '.'}${i}`, node.depth + 1, node.side, node.color));
    const sum = node._ch.reduce((a, c) => a + span(c), 0);
    return Math.max(node.h + GAP, sum);
  };
  const place = (node, top, height) => {
    node.y = top + height / 2;
    node.x = node.side * node.depth * COL;
    nodes.push(node);
    if (!node._ch) return;
    let y = top + (height - node._ch.reduce((a, c) => a + c._span, 0)) / 2;
    for (const c of node._ch) { place(c, y, c._span); edges.push({ from: node, to: c, color: c.color }); y += c._span; }
  };
  const spanAll = (node) => { node._span = span(node); const walk = (n) => (n._ch || []).forEach((c) => { c._span = span(c); walk(c); }); walk(node); return node._span; };

  const root = mk(m, 'r', 0, 0, '#7c4dff');
  root.x = 0; root.y = 0;
  nodes.push(root);
  const branches = kids(m);
  const half = Math.ceil(branches.length / 2);
  for (const side of [1, -1]) {
    const list = branches.map((b, i) => ({ b, i })).filter(({ i }) => (side === 1 ? i < half : i >= half));
    const items = list.map(({ b, i }) => mk(b, String(i), 1, side, PALETTE[i % PALETTE.length]));
    const spans = items.map(spanAll);
    const total = spans.reduce((a, s) => a + s, 0);
    let y = -total / 2;
    items.forEach((it, k) => { place(it, y, spans[k]); edges.push({ from: root, to: it, color: it.color }); y += spans[k]; });
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - n.w / 2); maxX = Math.max(maxX, n.x + n.w / 2);
    minY = Math.min(minY, n.y - n.h / 2); maxY = Math.max(maxY, n.y + n.h / 2);
  }
  const box = { x: minX - 16, y: minY - 16, w: maxX - minX + 32, h: maxY - minY + 32 };
  return { nodes: nodes.map(({ _ch, _span, ...n }) => n), edges: edges.map((e) => ({ from: e.from.id, to: e.to.id, color: e.color, x1: e.from.x + (e.to.side * e.from.w) / 2, y1: e.from.y, x2: e.to.x - (e.to.side * e.to.w) / 2, y2: e.to.y })), box };
}

/** Chuỗi SVG. quiz: ẩn chữ các nhánh (trừ gốc), revealed: Set id đã hé. Mọi chữ đều được escape. */
export function mindmapSvg(lay, { quiz = false, revealed = new Set() } = {}) {
  const { box } = lay;
  const path = (e) => { const mx = (e.x1 + e.x2) / 2; return `<path d="M${e.x1} ${e.y1} C${mx} ${e.y1} ${mx} ${e.y2} ${e.x2} ${e.y2}" stroke="${e.color}" stroke-width="${e.from === 'r' ? 5 : 3}" fill="none" stroke-linecap="round"/>`; };
  const node = (n) => {
    const hide = quiz && n.depth > 0 && !revealed.has(n.id);
    const fill = n.depth === 0 ? '#7c4dff' : n.depth === 1 ? n.color : '#fff';
    const ink = n.depth <= 1 ? '#fff' : '#333';
    const stroke = n.depth >= 2 ? n.color : 'none';
    const lines = hide ? ['❓'] : n.lines;
    const h = hide ? LINE + PAD * 2 : n.h;
    const ty = n.y - (lines.length * LINE) / 2 + LINE * 0.75;
    const action = quiz && n.depth > 0 ? 'reveal' : n.kids.length ? 'toggle' : '';
    const badge = n.kids.length && n.depth > 0 ? `<circle cx="${n.x + (n.side * n.w) / 2}" cy="${n.y}" r="10" fill="#fff" stroke="${n.color}" stroke-width="2"/><text x="${n.x + (n.side * n.w) / 2}" y="${n.y + 5}" text-anchor="middle" font-size="15" font-weight="800" fill="${n.color}">${n.collapsed ? '+' : '−'}</text>` : '';
    return `<g class="mm-node${action ? ' tap' : ''}" data-id="${esc(n.id)}" data-act="${action}" role="${action ? 'button' : 'img'}" tabindex="${action ? 0 : -1}" aria-label="${esc(hide ? 'ô bị che, chạm để xem' : n.lines.join(' '))}${n.collapsed ? ' (đang thu gọn)' : ''}">`
      + `<rect x="${n.x - n.w / 2}" y="${n.y - h / 2}" width="${n.w}" height="${h}" rx="14" fill="${hide ? '#f3eeff' : fill}" stroke="${hide ? '#b39ddb' : stroke}" stroke-width="2" ${hide ? 'stroke-dasharray="5 4"' : ''}/>`
      + lines.map((l, i) => `<text x="${n.x}" y="${ty + i * LINE}" text-anchor="middle" font-size="${n.depth === 0 ? 16 : 14}" font-weight="${n.depth <= 1 ? 800 : 600}" fill="${hide ? '#7c4dff' : ink}">${esc(l)}</text>`).join('')
      + badge + '</g>';
  };
  return `<svg class="mm-color" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" width="${Math.round(box.w)}" height="${Math.round(box.h)}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Sơ đồ tư duy">${lay.edges.map(path).join('')}${lay.nodes.map(node).join('')}</svg>`;
}
