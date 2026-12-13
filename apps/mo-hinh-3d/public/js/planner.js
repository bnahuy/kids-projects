// Chuyển mô tả của bé thành "scene plan". Chạy được cả ở client (fallback) lẫn trong Worker (kiểm tra kết quả AI).

export const TYPES = [
  'house', 'school', 'tree', 'flower', 'person', 'animal', 'mountain', 'river', 'lake', 'cloud', 'sun', 'moon',
  'raindrop', 'rain', 'arrow', 'sign', 'car', 'bus', 'boat', 'traffic_light', 'road', 'fence', 'bush', 'planet',
  'star', 'coral', 'seaweed', 'custom',
];
export const GROUNDS = ['grass', 'water', 'sand', 'snow', 'road', 'space', 'sea'];
export const SKIES = ['day', 'rain', 'night', 'none'];
export const STYLES = ['board', 'diorama'];
export const ANIMALS = ['cat', 'dog', 'bird', 'fish', 'chicken'];
export const MAX_INPUT = 300;

/** Bỏ dấu, chữ thường, chỉ giữ chữ-số-khoảng trắng. */
export function normalize(s) {
  return ' ' + String(s || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() + ' ';
}

const has = (n, kw) => n.includes(' ' + kw + ' ');

const P = (type, label, extra = {}) => ({ type, ...(label ? { label } : {}), ...extra });

export const PRESETS = [
  {
    id: 'life',
    keys: ['ve dep cuoc song', 've dep trong cuoc song', 'cuoc song', 'gia dinh', 'ngoi nha cua em'],
    plan: {
      title: 'Vẻ đẹp trong cuộc sống', style: 'board', ground: 'grass', sky: 'day',
      items: [P('house', 'Ngôi nhà', { color: '#f7d34a' }), P('tree', null, { count: 2 }), P('person', 'Mẹ', { variant: 'adult' }), P('person', 'Bé', { variant: 'child' }), P('flower')],
    },
  },
  {
    id: 'water',
    keys: ['vong tuan hoan', 'tuan hoan cua nuoc', 'tuan hoan nuoc', 'chu trinh nuoc', 'vong tuan hoan cua nuoc'],
    plan: {
      title: 'Vòng tuần hoàn của nước', style: 'diorama', ground: 'grass', sky: 'rain',
      items: [P('mountain'), P('cloud'), P('sun'), P('rain'), P('river'), P('lake'), P('arrow', 'Bốc hơi'), P('arrow', 'Ngưng tụ'), P('arrow', 'Mưa')],
      captions: ['Bốc hơi', 'Ngưng tụ', 'Mưa'],
    },
  },
  {
    id: 'school',
    keys: ['truong hoc', 'lop hoc', 'truong cua em', 'ngoi truong', 'mai truong', 'truong em'],
    plan: {
      title: 'Ngôi trường của em', style: 'board', ground: 'grass', sky: 'day',
      items: [P('school', 'Ngôi trường'), P('tree', null, { count: 2 }), P('person', 'Cô giáo', { variant: 'adult' }), P('person', 'Học sinh', { variant: 'child' }), P('flower'), P('fence')],
    },
  },
  {
    id: 'traffic',
    keys: ['giao thong', 'an toan giao thong', 'den do', 'den tin hieu'],
    plan: {
      title: 'An toàn giao thông', style: 'board', ground: 'road', sky: 'day',
      items: [P('road'), P('traffic_light', 'Đèn giao thông'), P('car'), P('bus'), P('person', 'Bé', { variant: 'child' }), P('fence')],
    },
  },
  {
    id: 'sea',
    keys: ['day bien', 'duoi bien', 'dai duong', 'sinh vat bien', 'bien ca', 'the gioi bien', 'bien'],
    plan: {
      title: 'Thế giới đáy biển', style: 'diorama', ground: 'sea', sky: 'none',
      items: [P('coral', null, { count: 2 }), P('seaweed', null, { count: 2 }), P('animal', 'Cá', { variant: 'fish', count: 2 }), P('boat'), P('star', 'Sao biển')],
    },
  },
  {
    id: 'country',
    keys: ['nong thon', 'lang que', 'dong que', 'que huong', 'cau que', 'lang'],
    plan: {
      title: 'Làng quê yên bình', style: 'board', ground: 'grass', sky: 'day',
      items: [P('house', 'Nhà tranh', { color: '#f0c36d' }), P('tree', null, { count: 2 }), P('river'), P('animal', 'Gà', { variant: 'chicken' }), P('fence'), P('mountain'), P('sun'), P('cloud'), P('bush')],
    },
  },
  {
    id: 'city',
    keys: ['thanh pho', 'do thi', 'thanh pho cua em', 'phuong tien'],
    plan: {
      title: 'Thành phố của em', style: 'board', ground: 'road', sky: 'day',
      items: [P('house', 'Nhà cao', { color: '#8ec5f0' }), P('house', 'Nhà', { color: '#f2a6c0' }), P('car'), P('bus'), P('traffic_light'), P('tree')],
    },
  },
  {
    id: 'forest',
    keys: ['rung', 'dong vat', 'rung xanh', 'thu rung', 'dong vat hoang da', 'khu rung'],
    plan: {
      title: 'Rừng xanh và các loài vật', style: 'diorama', ground: 'grass', sky: 'day',
      items: [P('tree', null, { count: 3 }), P('bush'), P('animal', 'Mèo', { variant: 'cat' }), P('animal', 'Chim', { variant: 'bird' }), P('animal', 'Chó', { variant: 'dog' }), P('mountain'), P('sun')],
    },
  },
  {
    id: 'solar',
    keys: ['he mat troi', 'vu tru', 'hanh tinh', 'thien van', 'trai dat'],
    plan: {
      title: 'Hệ Mặt Trời', style: 'diorama', ground: 'space', sky: 'night',
      items: [P('sun', 'Mặt Trời'), P('planet', 'Trái Đất', { color: '#6cb7f0' }), P('planet', 'Sao Hỏa', { color: '#ee7b5a' }), P('planet', 'Sao Mộc'), P('moon'), P('star', null, { count: 2 })],
    },
  },
];

// Từ khoá -> loại chi tiết (đã bỏ dấu). Thứ tự quan trọng: cụm dài trước.
const KEYWORDS = [
  ['xe buyt', 'bus'], ['xe bus', 'bus'], ['xe khach', 'bus'], ['oto', 'car'], ['o to', 'car'], ['xe hoi', 'car'], ['xe', 'car'],
  ['den giao thong', 'traffic_light'], ['den do', 'traffic_light'],
  ['mat troi', 'sun'], ['mat trang', 'moon'], ['hanh tinh', 'planet'], ['ngoi sao', 'star'], ['ngoi sao', 'star'], ['sao', 'star'],
  ['san ho', 'coral'], ['rong bien', 'seaweed'], ['hang rao', 'fence'], ['hang rao', 'fence'], ['rao', 'fence'],
  ['truong hoc', 'school'], ['truong', 'school'], ['nha', 'house'], ['ngoi nha', 'house'],
  ['cay', 'tree'], ['rung', 'tree'], ['bui cay', 'bush'], ['bui', 'bush'], ['hoa', 'flower'],
  ['nui', 'mountain'], ['dong song', 'river'], ['con song', 'river'], ['suoi', 'river'], ['ho nuoc', 'lake'], ['ao', 'lake'], ['ho', 'lake'],
  ['may', 'cloud'], ['mua', 'rain'], ['giot mua', 'raindrop'], ['giot nuoc', 'raindrop'],
  ['duong', 'road'], ['thuyen', 'boat'], ['tau', 'boat'], ['mui ten', 'arrow'],
  ['me', 'person'], ['ba', 'person'], ['bo', 'person'], ['cha', 'person'], ['be', 'person'], ['em be', 'person'], ['hoc sinh', 'person'],
  ['co giao', 'person'], ['thay giao', 'person'], ['nguoi', 'person'], ['ong', 'person'], ['ban', 'person'],
  ['meo', 'animal:cat'], ['cho', 'animal:dog'], ['chim', 'animal:bird'], ['ca', 'animal:fish'], ['ga', 'animal:chicken'], ['con vat', 'animal:cat'], ['dong vat', 'animal:cat'],
];

const VN_LABEL = {
  house: 'Ngôi nhà', school: 'Ngôi trường', tree: null, flower: null, mountain: null, river: null, lake: null, cloud: null,
  sun: null, moon: null, rain: null, raindrop: null, road: null, boat: null, car: null, bus: null, traffic_light: null,
  bush: null, planet: null, star: null, coral: null, seaweed: null, fence: null, arrow: null,
};

function titleCase(s) {
  const t = String(s || '').trim().replace(/\s+/g, ' ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/** Tìm preset khớp nhất. */
export function matchPreset(n) {
  let best = null;
  let bestScore = 0;
  for (const p of PRESETS) {
    let sc = 0;
    for (const k of p.keys) if (has(n, k)) sc = Math.max(sc, k.split(' ').length * 10 + k.length);
    if (sc > bestScore) {
      best = p;
      bestScore = sc;
    }
  }
  return best;
}

export function clonePlan(p) {
  return JSON.parse(JSON.stringify(p));
}

/** Trích các vật thể được nhắc tới trong câu. */
export function extractItems(n) {
  const found = [];
  const seen = new Set();
  let rest = n;
  for (const [kw, tv] of KEYWORDS) {
    if (!has(rest, kw)) continue;
    const [type, variant] = tv.split(':');
    const key = type + (variant || '');
    if (seen.has(key)) continue;
    seen.add(key);
    // loại cụm đã dùng để từ ngắn (vd "xe") không khớp lại trong "xe buyt"
    rest = rest.split(' ' + kw + ' ').join('  ');
    const it = { type };
    if (variant) it.variant = variant;
    if (VN_LABEL[type]) it.label = VN_LABEL[type];
    found.push(it);
  }
  return found;
}

export function planFromText(text) {
  const raw = String(text || '').slice(0, MAX_INPUT).trim();
  const n = normalize(raw);
  const preset = matchPreset(n);
  let plan;
  if (preset) {
    plan = clonePlan(preset.plan);
    // thêm vật thể bé nhắc tới mà preset chưa có
    const have = new Set(plan.items.map((i) => i.type));
    for (const it of extractItems(n)) if (!have.has(it.type) && plan.items.length < 10) plan.items.push(it);
    plan.source = 'keyword';
    plan.preset = preset.id;
  } else {
    const items = extractItems(n);
    plan = {
      title: cleanTitle(raw) || titleCase(raw) || 'Mô hình của em',
      style: 'board',
      ground: guessGround(n),
      sky: has(n, 'mua') ? 'rain' : has(n, 'dem') || has(n, 'sao') ? 'night' : 'day',
      items: items.length ? items : [],
      source: 'keyword',
    };
    if (!items.length) {
      plan.items.push({ type: 'custom', label: titleCase(raw).slice(0, 30) || 'Ý tưởng của em' }, { type: 'tree', count: 2 }, { type: 'flower' });
    } else if (items.length === 1) {
      plan.items.push({ type: 'tree' }, { type: 'flower' });
    }
  }
  if (plan.title.length > 60) plan.title = plan.title.slice(0, 57) + '…';
  return sanitizePlan(plan) || plan;
}

function guessGround(n) {
  if (has(n, 'bien') || has(n, 'ca map')) return 'sea';
  if (has(n, 'tuyet')) return 'snow';
  if (has(n, 'sa mac') || has(n, 'cat')) return 'sand';
  if (has(n, 'vu tru')) return 'space';
  return 'grass';
}

const FILLER = new Set(['ko', 'k', 'hok', 'nha', 'di', 'nhe']);

/**
 * Làm sạch tiêu đề do bé gõ: bỏ từ thừa ở cuối (ko/k/hok/nha/đi...), ký tự lặp cuối từ
 * (thôngg -> thông), dùng tiêu đề preset nếu trùng khoá preset. Idempotent.
 */
export function cleanTitle(raw) {
  let words = String(raw ?? '').replace(/[\u0000-\u001f<>]/g, ' ').split(/\s+/).filter(Boolean);
  const fold = (w) => normalize(w).trim();
  while (words.length > 1 && FILLER.has(fold(words[words.length - 1]))) words.pop();
  words = words.map((w) => (/^\p{L}+$/u.test(w) && w.length > 3 ? w.replace(/(\p{L})\1+$/u, '$1') : w));
  let t = words.join(' ').trim();
  if (!t) return '';
  const n = normalize(t);
  for (const p of PRESETS) if (p.keys.some((k) => n === ' ' + k + ' ')) return p.plan.title;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const clean = (s, max) => String(s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Kiểm tra + làm sạch plan (từ AI hoặc từ nơi khác). Trả về null nếu không dùng được. */
export function sanitizePlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
  const items = [];
  for (const it of raw.items) {
    if (!it || typeof it !== 'object') continue;
    let type = String(it.type || '').toLowerCase().trim();
    let label = it.label ? clean(it.label, 30) : '';
    if (!TYPES.includes(type)) {
      if (!label && type) label = clean(type.replace(/_/g, ' '), 30);
      type = 'custom';
    }
    if (type === 'sign') continue; // luôn tự thêm biển tên
    const out = { type };
    if (label) out.label = label;
    if (type === 'custom' && !out.label) out.label = 'Chi tiết';
    if (typeof it.color === 'string' && HEX.test(it.color)) out.color = it.color;
    if (type === 'person') out.variant = it.variant === 'child' ? 'child' : 'adult';
    if (type === 'animal') out.variant = ANIMALS.includes(it.variant) ? it.variant : 'cat';
    const c = Math.round(Number(it.count));
    if (c > 1) out.count = Math.min(c, 4);
    items.push(out);
    if (items.length >= 14) break;
  }
  if (!items.length) return null;
  const title = clean(cleanTitle(raw.title || ''), 60) || 'Mô hình của em';
  const plan = {
    title,
    style: STYLES.includes(raw.style) ? raw.style : 'board',
    ground: GROUNDS.includes(raw.ground) ? raw.ground : 'grass',
    sky: SKIES.includes(raw.sky) ? raw.sky : 'day',
    items,
  };
  if (Array.isArray(raw.captions)) {
    const caps = raw.captions.filter((x) => typeof x === 'string').map((x) => clean(x, 30)).filter(Boolean).slice(0, 6);
    if (caps.length) plan.captions = caps;
  }
  if (raw.source) plan.source = raw.source;
  if (raw.preset) plan.preset = raw.preset;
  return plan;
}

export const EXAMPLES = [
  { emoji: '🏠', text: 'Vẻ đẹp trong cuộc sống' },
  { emoji: '💧', text: 'Vòng tuần hoàn của nước' },
  { emoji: '🏫', text: 'Ngôi trường của em' },
  { emoji: '🚦', text: 'An toàn giao thông' },
  { emoji: '🐠', text: 'Thế giới đáy biển' },
  { emoji: '🌾', text: 'Làng quê yên bình' },
  { emoji: '🏙️', text: 'Thành phố của em' },
  { emoji: '🦊', text: 'Rừng xanh và động vật' },
  { emoji: '🪐', text: 'Hệ mặt trời' },
];
