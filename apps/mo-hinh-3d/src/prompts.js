// Prompt builder cho FLUX (Workers AI) và Gemini. Không gọi AI ở đây, chỉ dựng chuỗi + khoá cache.
import { buildVariants } from '../public/js/variants.js';

export const STYLE =
  "kawaii clip art, flat pastel colors, chibi proportions, dot eyes, thin brown outline, full body, isolated on pure white background, no text, no border, no shadow";

export const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';

/** Bỏ dấu tiếng Việt, hạ chữ thường, gọn khoảng trắng. */
export function stripAccents(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function slug(s) {
  return stripAccents(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'x';
}

/** Từ điển nhỏ nhãn tiếng Việt (không dấu) -> tiếng Anh. */
export const DICT = {
  'me': 'mother', 'bo': 'father', 'ba': 'father', 'be': 'child', 'em be': 'little child', 'con': 'child',
  'be gai': 'little girl', 'be trai': 'little boy', 'co gai': 'girl', 'cau be': 'boy',
  'anh': 'older brother', 'chi': 'older sister', 'em': 'little child', 'co giao': 'young female teacher',
  'thay giao': 'young male teacher', 'hoc sinh': 'schoolchild', 'bac si': 'young doctor', 'cong an': 'traffic police officer',
  'nong dan': 'young farmer', 'ong': 'young grandfather', 'ba noi': 'young grandmother',
  'ngoi nha': 'house', 'nha': 'house', 'truong hoc': 'school', 'ngoi truong': 'school',
  'cay': 'tree', 'cay xanh': 'green tree', 'cay dua': 'coconut tree', 'hoa': 'flower', 'bong hoa': 'flower', 'hoa hong': 'rose',
  'hoa huong duong': 'sunflower', 'co': 'grass tuft', 'bui cay': 'bush',
  'meo': 'cat', 'cho': 'dog', 'chim': 'bird', 'ca': 'fish', 'ga': 'chicken', 'trau': 'water buffalo', 'bo sua': 'cow',
  'con meo': 'cat', 'con cho': 'dog', 'con chim': 'bird', 'con ca': 'fish', 'con ga': 'chicken', 'con trau': 'water buffalo',
  'mat troi': 'smiling sun', 'mat trang': 'crescent moon', 'ngoi sao': 'star', 'may': 'fluffy cloud', 'dam may': 'fluffy cloud',
  'mua': 'rain cloud', 'giot mua': 'raindrop', 'nui': 'mountain', 'song': 'river', 'ho': 'lake', 'bien': 'sea',
  'thuyen': 'sailboat', 'chiec thuyen': 'sailboat', 'tau': 'ship', 'xe': 'car', 'xe buyt': 'bus', 'o to': 'car',
  'san ho': 'coral', 'rong bien': 'seaweed', 'ca heo': 'dolphin', 'rua': 'turtle', 'cua': 'crab', 'bach tuoc': 'octopus',
  'trai dat': 'planet earth', 'sao hoa': 'planet mars', 'hanh tinh': 'planet', 'phi hanh gia': 'astronaut',
  'den giao thong': 'traffic light', 'bien bao': 'road sign', 'hang rao': 'fence',
  'voi': 'elephant', 'ho vang': 'tiger', 'huou': 'deer', 'tho': 'rabbit', 'gau': 'bear', 'khi': 'monkey', 'cao': 'fox',
};

export function labelToEnglish(label) {
  const k = stripAccents(label);
  if (!k) return '';
  if (DICT[k]) return DICT[k];
  // bỏ tiền tố "con"/"cay"... nếu phần còn lại có trong từ điển
  const parts = k.split(' ');
  if (parts.length > 1 && DICT[parts.slice(1).join(' ')]) return DICT[parts.slice(1).join(' ')];
  return String(label).replace(/[\u0000-\u001f"<>{}\\]/g, ' ').trim().slice(0, 40);
}

const TYPE_EN = {
  house: 'a cozy little house with a red roof, door and windows',
  school: 'a cheerful school building with a flag and a clock',
  tree: 'a round green leafy tree with a brown trunk',
  bush: 'a small round green bush',
  flower: 'a single blooming flower with green stem and leaves',
  mountain: 'a green mountain with a snowy peak',
  cloud: 'a fluffy white cloud with a cute face',
  sun: 'a smiling sun with short rays',
  moon: 'a smiling crescent moon',
  star: 'a cute yellow smiling star',
  raindrop: 'a smiling blue raindrop',
  rain: 'a small rain cloud with smiling raindrops',
  arrow: 'a curved cute arrow',
  boat: 'a small sailboat with a smiling sail',
  car: 'a little cute car',
  bus: 'a little cute city bus',
  traffic_light: 'a traffic light with red yellow green lights',
  fence: 'a short white picket fence',
  planet: 'a cute planet with a ring',
  coral: 'a branching pink coral',
  seaweed: 'a wavy green seaweed plant',
  river: 'a winding blue river', lake: 'a round blue lake', road: 'a short winding road',
  custom: 'a cute object',
};
const TYPE_SHORT = {
  house: 'house', school: 'school', tree: 'tree', bush: 'bush', flower: 'flower', mountain: 'mountain', cloud: 'cloud', sun: 'sun', moon: 'moon', star: 'star',
  raindrop: 'raindrop', rain: 'rain cloud', arrow: 'arrow', boat: 'sailboat', car: 'car', bus: 'bus', traffic_light: 'traffic light', fence: 'picket fence',
  planet: 'planet', coral: 'coral', seaweed: 'seaweed', river: 'river', lake: 'lake', road: 'road', custom: 'object',
};
const ANIMAL_EN = {
  cat: 'a cute cat sitting', dog: 'a cute puppy standing', bird: 'a cute little bird', fish: 'a cute round fish', chicken: 'a cute little chicken',
};

const ADULT_OUTFIT = {
  mother: 'a young Vietnamese mother with black hair in a bun, pink sweater',
  father: 'a young Vietnamese father with short black hair, blue shirt',
};

/** Mô tả chủ thể (tiếng Anh) cho sticker. */
export function subjectFor(type, label, variant) {
  const en = labelToEnglish(label);
  if (type === 'person') {
    if (variant === 'child') {
      const girl = /girl/.test(en);
      return `a happy Vietnamese ${girl ? 'little girl' : en === 'little boy' ? 'little boy' : 'child'} with black hair, bright clothes, standing`;
    }
    if (ADULT_OUTFIT[en]) return ADULT_OUTFIT[en] + ', standing';
    return `a young Vietnamese adult${en ? ' (' + en + ')' : ''} with black hair, standing`;
  }
  if (type === 'animal') return ANIMAL_EN[variant] || (en ? `a cute ${en}` : 'a cute animal');
  const base = TYPE_EN[type] || TYPE_EN.custom;
  if (type === 'custom' && en) return `a cute ${en}`;
  if (en && !['house', 'tree', 'flower', 'cloud', 'sun', 'moon'].includes(type)) return `${base} (${en})`;
  return base;
}

export function stickerPrompt(type, label, variant) {
  return `${subjectFor(type, label, variant)}, ${STYLE}`;
}

/** Lấy gọn plan để dựng prompt/khoá preview. */
export function normalizePlan(plan) {
  const items = (plan?.items || []).slice(0, 12).map((it) => ({
    type: String(it.type),
    label: it.label ? String(it.label).slice(0, 40) : undefined,
    variant: it.variant || undefined,
    count: Math.min(3, Math.max(1, Number(it.count) || 1)),
  }));
  return { ground: plan?.ground || 'grass', sky: plan?.sky || 'day', items };
}

const PERSON_SHORT = { child: 'Vietnamese child', adult: 'Vietnamese adult' };

export function previewPrompt(plan, level = 'easy') {
  const p = normalizePlan(plan);
  const names = p.items.map((it) => {
    const en = labelToEnglish(it.label);
    const s = it.type === 'person' ? en || PERSON_SHORT[it.variant] || 'person' : it.type === 'animal' ? en || it.variant || 'animal' : en || TYPE_SHORT[it.type] || it.type;
    return (it.count > 1 ? `${it.count} x ` : '') + s;
  });
  const ground = { grass: 'green grass', water: 'blue water', sand: 'sand', snow: 'white snow', road: 'grey road', space: 'dark starry space', sea: 'blue sea' }[p.ground] || 'green grass';
  const how = level === 'hard' ? 'folded 3D paper boxes, painted backdrop' : 'flat standing paper cut-outs';
  return `photo of a cute children's paper craft 3D diorama on a classroom wooden desk, made by a 4th grader, ${how}, ${ground} base, containing: ${names.join('; ')}. Bright light, no text, no people.`;
}

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const stickerKey = (type, label, variant) => `stk:v1:${slug(type)}:${slug(label || '')}:${slug(variant || 'default')}`;

export async function previewKey(plan, level) {
  const h = await sha256Hex(JSON.stringify(normalizePlan(plan)));
  return `pre:v1:${h.slice(0, 40)}:${level === 'hard' ? 'hard' : 'easy'}`;
}

/** Khoá v2 có provider (ảnh Gemini và FLUX không lẫn nhau). */
export const stickerKeyV2 = (provider, type, label, variant) => `stk:v2:${provider}:${slug(type)}:${slug(label || '')}:${slug(variant || 'default')}`;

export async function previewKeyV2(provider, plan, level) {
  const h = await sha256Hex(JSON.stringify(normalizePlan(plan)));
  return `pre:v2:${provider}:${h.slice(0, 40)}:${level === 'hard' ? 'hard' : 'easy'}`;
}

/** Prompt cho Gemini: vẽ đúng phong cách ảnh tham chiếu (ảnh được đính kèm). */
export function stickerPromptGemini(type, label, variant) {
  return `Draw ${subjectFor(type, label, variant)} in exactly the same cute style as the reference image (style only), full body, isolated on pure white background, no text, no border, no shadow.`;
}

export function previewPromptGemini(plan, level = 'easy') {
  return `${previewPrompt(plan, level)}. Landscape 3:2 image.`;
}

// ---------------------------------------------------------------- trang A4 do Gemini vẽ

const FOLDED = new Set(['house', 'school', 'mountain', 'car', 'bus', 'boat', 'traffic_light']);

/** Khoá cache trang sheet: gồm cả title (chữ in trên trang) nên khác previewKey. v2 = prompt rút gọn (V5). */
export async function sheetKey(plan, level, page) {
  const p = normalizePlan(plan);
  const h = await sha256Hex(JSON.stringify({ title: String(plan?.title || ''), ...p }));
  return `sheet:v2:gemini:${h.slice(0, 40)}:${level === 'hard' ? 'hard' : 'easy'}:${page === 2 ? 2 : 1}`;
}

const q = (s) => String(s).replace(/["\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();

/** Các mảnh (đã đánh số, nhãn tiếng Việt in hoa) của một trang, lấy từ chính bộ dựng mẫu để khớp trang code. */
export function sheetPieces(plan, level, page = 1) {
  const v = buildVariants(plan)[level === 'hard' ? 'hard' : 'easy'];
  let list = v.pages.flatMap((pg) => pg.items.map((it) => it.piece));
  if (level === 'hard') {
    const p1 = (pc) => pc.id === 'base' || pc.id === 'backdrop' || FOLDED.has(String(pc.id).split('-')[0]);
    list = list.filter((pc) => (page === 2 ? !p1(pc) : p1(pc)));
  }
  return list.sort((x, y) => x.num - y.num).map((pc) => q(pc.title));
}

const BASE_EN = {
  grass: 'grass green with a brown path', water: 'sea blue', sea: 'sea blue', sand: 'sand yellow', snow: 'white-blue', road: 'grey with white road markings', space: 'dark blue with stars',
};

export function sheetPrompt(plan, level = 'easy', page = 1) {
  const hard = level === 'hard';
  const pg = hard && page === 2 ? 2 : 1;
  const title = q(String(plan?.title || 'Mô hình của em')).toUpperCase();
  const labels = sheetPieces(plan, level, pg);
  const types = new Set((plan?.items || []).map((i) => i.type));
  const base = BASE_EN[normalizePlan(plan).ground] || BASE_EN.grass;
  const sign = 'Name sign "BIỂN TÊN" drawn exactly once: tent card with only the title and "Lớp: ......".';
  const out = ['A4 portrait paper-craft cut-out sheet, layout like the reference image, kawaii flat pastel, white background, black outlines, 8mm margins.'];
  out.push(
    `- Header: pale yellow band, exact title "MẪU CẮT DÁN MÔ HÌNH 3D: ${title}", subtitle "Cắt theo nét liền —, Gấp theo nét đứt - - -, Bôi keo dán". Correct diacritics; no other text.`
  );
  out.push(`- Page ${pg}/${hard ? 2 : 1}, numbered parts with exact labels: ${labels.map((l) => `"${l}"`).join(', ')}. Draw only these parts.`);
  if (!hard) {
    out.push(
      `- Every standing detail incl. houses: flat card, white sticker outline, fold tab "Gấp đế". Base: plain rectangle, ${base}, with boxes "Vị trí dán ...". ${sign} Legend "Ký hiệu": solid=cut, dashed=fold, hatched=glue.`
    );
  } else if (pg === 1) {
    out.push(
      `- Flat nets: base (${base}), backdrop, house box + roof, pyramid mountain, vehicle box; dashed folds, solid cuts, tabs "Dán keo". Legend "Ký hiệu": solid=cut, dashed=fold, hatched=glue.`
    );
  } else {
    out.push(`- Standing cards (white sticker outline), fold tab "Gấp đế". ${sign}`);
  }
  if (types.has('custom')) out.push('- Unknown objects: a cute illustration of the label, never an empty frame.');
  return out.join('\n');
}
