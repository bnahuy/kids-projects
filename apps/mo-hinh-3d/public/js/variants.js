// Từ scene plan sinh 2 mẫu: Dễ (thẻ phẳng, 1 trang) và Khó (khối gấp 3D, 2-3 trang).
import { getPart, basePiece, backdropPiece, itemOpts, partName } from './parts/index.js';
import { layoutPieces } from './layout.js';

const EASY_MAX_ITEMS = 5; // + biển tên = 6 chi tiết (chưa tính đế)
const HARD_MAX_ITEMS = 12;
const DROP_ORDER = ['arrow', 'raindrop', 'fence', 'bush', 'star', 'moon', 'road', 'flower', 'seaweed', 'coral', 'lake', 'rain', 'sun', 'cloud', 'river', 'planet', 'boat', 'bus', 'car', 'traffic_light', 'mountain', 'animal', 'tree', 'person', 'house', 'school', 'custom'];

export const MATERIAL_INFO = {
  paper: { emoji: '📄', label: 'Giấy A4' },
  cardboard: { emoji: '📦', label: 'Bìa cứng hoặc nắp hộp giày (làm đế)' },
  shoebox: { emoji: '👟', label: 'Hộp giày (làm sân khấu cho mô hình)' },
  scissors: { emoji: '✂️', label: 'Kéo (mũi tròn)' },
  glue: { emoji: '🧴', label: 'Hồ dán / keo sữa' },
  pencils: { emoji: '🖍️', label: 'Bút chì màu / bút sáp' },
  ruler: { emoji: '📏', label: 'Thước kẻ (để gấp cho thẳng)' },
  sticks: { emoji: '🍦', label: 'Que kem (làm cán cho biển tên, mây)' },
  cotton: { emoji: '☁️', label: 'Bông gòn (làm mây)' },
  clay: { emoji: '🟤', label: 'Đất nặn (giữ cho mô hình đứng vững)' },
  tape: { emoji: '📎', label: 'Băng keo trong' },
};
export const SAFETY = 'Nhờ bố mẹ giúp khi dùng kéo hoặc dao rọc giấy nhé!';

const roundTo5 = (m) => Math.max(10, Math.ceil(m / 5) * 5);

function expandItems(plan, level) {
  let list = [];
  for (const it of plan.items) {
    const cap = level === 'easy' ? (it.type === 'tree' ? 2 : 1) : 3;
    const n = Math.min(it.count || 1, cap);
    for (let i = 0; i < n; i++) list.push({ ...it, count: undefined });
  }
  if (level === 'hard') {
    const has = (t) => list.some((i) => i.type === t);
    const decos = [];
    if (plan.ground === 'grass') {
      if (!has('flower')) decos.push({ type: 'flower' });
      if (!has('bush')) decos.push({ type: 'bush' });
    }
    if (plan.sky === 'day' && !has('cloud') && !has('sun')) decos.push({ type: 'sun' });
    for (const d of decos) if (list.length < HARD_MAX_ITEMS) list.push(d);
  }
  return list;
}

function dropLowest(list, keepAtLeast = 1) {
  if (list.length <= keepAtLeast) return list;
  const rank = (it) => DROP_ORDER.indexOf(it.type);
  let idx = 0;
  // chọn phần tử có rank thấp nhất (ưu tiên bỏ), trong số đó lấy cái cuối
  let min = Infinity;
  list.forEach((it, i) => {
    const r = rank(it) === -1 ? 99 : rank(it);
    if (r <= min) {
      min = r;
      idx = i;
    }
  });
  return list.filter((_, i) => i !== idx);
}

/** Xếp vật thể thành 3 hàng (sau/giữa/trước) trên đế: dùng chung cho đế in và ảnh xem trước. */
function placeAll(instances, baseH) {
  const rows = { back: [], mid: [], front: [] };
  const order = ['back', 'mid', 'front'];
  for (const inst of instances) {
    let r = getPart(inst.type).row;
    let guard = 0;
    while (rows[r].length >= 5 && guard++ < 3) r = order[(order.indexOf(r) + 1) % 3];
    rows[r].push(inst);
  }
  const ys = { back: 0.18, mid: 0.45, front: 0.82 };
  for (const r of order) {
    const n = rows[r].length;
    rows[r].forEach((inst, i) => {
      inst.row = r;
      inst.nx = Math.min(0.92, 0.1 + (0.8 * (i + 0.5)) / n + (r === 'front' && n < 5 ? 0.4 * (0.8 / n) : 0));
      inst.ny = ys[r];
      inst.sx = inst.nx * 190;
      inst.sy = inst.ny * baseH;
    });
  }
}

function buildVariant(plan, level, { outline = false } = {}) {
  const hard = level === 'hard';
  const title = plan.title;
  let items = expandItems(plan, level);
  if (!hard) while (items.length > EASY_MAX_ITEMS) items = dropLowest(items);
  if (hard && items.length > HARD_MAX_ITEMS) while (items.length > HARD_MAX_ITEMS) items = dropLowest(items);

  const scales = hard ? [1, 0.9, 0.8, 0.7, 0.62] : [1, 0.9, 0.8, 0.7, 0.6, 0.5];
  let result = null;
  let guard = 0;
  while (!result) {
    for (const s of scales) {
      const r = assemble(plan, level, items, s, outline);
      const ok = hard ? r.pages.length >= 2 && r.pages.length <= 3 : r.pages.length === 1;
      if (ok || (hard && r.pages.length < 2)) {
        result = r;
        break;
      }
    }
    if (!result) {
      if (items.length <= 1 || guard++ > 20) {
        result = assemble(plan, level, items, scales[scales.length - 1], outline);
        break;
      }
      items = dropLowest(items);
    }
  }
  return { ...result, level, hard, stars: hard ? 3 : 1, title, plan, outline };
}

function assemble(plan, level, rawItems, s, outline) {
  const hard = level === 'hard';
  const baseH = hard ? 105 : 100;
  const useBackdrop = hard;
  const instances = rawItems.map((it, i) => ({ ...it, id: i }));
  const signInst = { type: 'sign', label: plan.title, id: 'sign' };
  const all = [...instances, signInst];
  placeAll(all, baseH);

  // vị trí dán dự kiến trên đế
  const slots = all.map((inst) => {
    const part = getPart(inst.type);
    const o = itemOpts(inst, { hard, outline, s: 1, title: plan.title });
    const nat = part.flat(o);
    const w = part.ground ? Math.min(nat.w * 0.55, 48) : inst.type === 'sign' ? 34 : Math.max(16, Math.min(nat.w * 0.8, 34));
    const slabel = inst.type === 'sign' ? 'biển tên' : (inst.label || partName(inst.type, o)).toLowerCase();
    const rowN = all.filter((x) => x.row === inst.row).length;
    return { label: slabel, x: inst.sx, y: inst.sy, w: Math.min(w, ((190 * 0.8) / rowN) * 0.92), h: part.ground ? 9 : 13 };
  });

  const pieces = [];
  let num = 1;
  const push = (p, extra = {}) => {
    pieces.push({ ...p, ...extra, title: `${num}. ${String(p.title || '').toUpperCase()}`, num });
    num++;
    return num - 1;
  };
  const basePc = basePiece({ outline }, { ground: plan.ground, slots, h: baseH });
  push(basePc, { page: 1, id: 'base', title: 'Đế mô hình', cost: hard ? 10 : 8 });
  if (useBackdrop) push(backdropPiece({ outline }, { sky: plan.sky, ground: plan.ground }), { page: 1, id: 'backdrop', cost: 6, title: 'Phông nền' });

  const groups = new Map();
  const needs = new Set();
  let cost = hard ? 10 + 6 : 8;
  const itemsAndSign = [...instances];
  for (const inst of itemsAndSign) {
    const part = getPart(inst.type);
    const o = itemOpts(inst, { hard, outline, s });
    const ps = hard ? part.net(o) : [part.flat(o)];
    const nums = ps.map((p) => push(p, { id: `${inst.type}-${inst.id}` }));
    cost += hard ? part.cost.netMin : part.cost.flatMin;
    for (const nd of part.needs) if (hard || nd === 'clay') needs.add(nd);
    if (hard && part.needs.includes('ruler')) needs.add('ruler');
    const label = inst.label || partName(inst.type, o);
    const key = `${inst.type}|${inst.variant || ''}|${label}`;
    if (!groups.has(key)) groups.set(key, { part, o, label, copies: 0, nums: [] });
    const g = groups.get(key);
    g.copies++;
    g.nums.push(...nums);
  }
  const signPart = getPart('sign');
  const so = { title: plan.title, outline, hard };
  const signNum = push(hard ? signPart.net(so)[0] : signPart.flat(so), { id: 'sign' });
  cost += hard ? signPart.cost.netMin : signPart.cost.flatMin;
  if (hard) needs.add('sticks');

  const pages = layoutPieces(pieces, { itemsFromPage2: hard });

  // thời gian
  const minutes = { color: roundTo5(cost), outline: roundTo5(cost * 1.3) };

  // vật liệu
  const keys = ['paper', 'cardboard', 'scissors', 'glue', 'pencils', 'tape'];
  if (hard && (plan.style === 'diorama' || plan.sky === 'rain')) keys.splice(2, 0, 'shoebox');
  for (const k of ['ruler', 'sticks', 'cotton', 'clay']) if (needs.has(k)) keys.push(k);
  const materials = keys.map((k) => ({
    key: k,
    ...MATERIAL_INFO[k],
    label: k === 'paper' ? `Giấy A4 (${pages.length} tờ)` : MATERIAL_INFO[k].label,
  }));

  // các bước
  const steps = [];
  steps.push(`🖨️ In ${pages.length} tờ giấy A4. Khi in chọn tỉ lệ 100% (không chọn "vừa trang") để mẫu đúng kích thước.`);
  if (outline) steps.push('🎨 Tô màu thật đẹp cho các chi tiết trước khi cắt nhé.');
  steps.push(`✂️ Cắt đế (số 1) rồi dán lên ${hard && (plan.style === 'diorama' || plan.sky === 'rain') ? 'đáy hộp giày' : 'bìa cứng'} cho chắc.`);
  if (useBackdrop) steps.push(`🌤️ Cắt phông nền (số 2), gấp mép dưới rồi dán sau đế${plan.style === 'diorama' || plan.sky === 'rain' ? ' (hoặc dán vào thành hộp giày)' : ''}.`);
  for (const g of groups.values()) {
    const how = hard ? g.part.how.net(g.label) : g.part.how.flat(g.label);
    const nums = [...new Set(g.nums)];
    const refs = nums.length > 3 ? `số ${nums[0]}-${nums[nums.length - 1]}` : `số ${nums.join(', ')}`;
    steps.push(`${g.copies > 1 ? `Làm ${g.copies} cái. ` : ''}(${refs}) ${how}`);
  }
  steps.push(`🪧 Cắt biển tên (số ${signNum}), viết tên lớp của con vào chỗ trống rồi gấp đế dán lên đế.`);
  if (plan.captions && plan.captions.length) steps.push(`✏️ Viết các chữ "${plan.captions.join(' → ')}" bên cạnh mô hình cho đẹp.`);
  steps.push('🧩 Đặt từng chi tiết vào đúng "Vị trí dán" trên đế rồi dán chắc lại.');
  steps.push(outline ? '🌟 Kiểm tra lại, tô thêm màu và khoe sản phẩm với cô giáo!' : '🌟 Kiểm tra lại và khoe sản phẩm với cô giáo!');

  return {
    pieces,
    pages,
    scale: s,
    minutes,
    materials,
    steps,
    safety: SAFETY,
    slots,
    placements: all,
    backdrop: useBackdrop,
    ground: plan.ground,
    sky: plan.sky,
    shoebox: hard && (plan.style === 'diorama' || plan.sky === 'rain'),
    partCount: pieces.length - 1 - (useBackdrop ? 1 : 0),
    itemCount: instances.length + 1,
  };
}

export function buildVariants(plan, opts = {}) {
  return { easy: buildVariant(plan, 'easy', opts), hard: buildVariant(plan, 'hard', opts) };
}
export { buildVariant };
