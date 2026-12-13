// Prompt builder cho FLUX (Workers AI) và Gemini. Không gọi AI ở đây, chỉ dựng chuỗi + khoá cache.
import { buildVariants } from '../public/js/variants.js';

export const STYLE =
  "cute kawaii children's picture book clip art, flat colors, simple rounded shapes, chibi proportions (big round head, small body), tiny dot eyes, rosy cheeks, happy smile, clean thin dark brown outline, soft pastel palette, minimal shading, centered, full body, isolated on pure white background, no text, no border, no shadow";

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
const ANIMAL_EN = {
  cat: 'a cute cat sitting', dog: 'a cute puppy standing', bird: 'a cute little bird', fish: 'a cute round fish', chicken: 'a cute little chicken',
};

const ADULT_OUTFIT = {
  mother: 'a young Vietnamese mother with black hair tied in a bun, pink sweater and trousers',
  father: 'a young Vietnamese father with short black hair, blue shirt and trousers',
};

/** Mô tả chủ thể (tiếng Anh) cho sticker. */
export function subjectFor(type, label, variant) {
  const en = labelToEnglish(label);
  if (type === 'person') {
    if (variant === 'child') {
      const girl = /girl/.test(en);
      return `a happy Vietnamese ${girl ? 'little girl' : en === 'little boy' ? 'little boy' : 'child about 8 years old'} with black hair, smiling cheerfully, wearing bright casual clothes, standing`;
    }
    if (ADULT_OUTFIT[en]) return ADULT_OUTFIT[en] + ', smiling, standing';
    return `a young cheerful Vietnamese adult${en ? ' (' + en + ')' : ''} with black hair, smiling, wearing casual clothes, standing`;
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

export function previewPrompt(plan, level = 'easy') {
  const p = normalizePlan(plan);
  const names = p.items.map((it) => {
    const s = it.type === 'person' || it.type === 'animal' ? subjectFor(it.type, it.label, it.variant) : labelToEnglish(it.label) || TYPE_EN[it.type] || it.type;
    return (it.count > 1 ? `${it.count} x ` : '') + s.replace(/, standing$/, '');
  });
  const ground = { grass: 'green grass', water: 'blue water', sand: 'sand', snow: 'white snow', road: 'grey road', space: 'dark starry space', sea: 'blue sea' }[p.ground] || 'green grass';
  const how = level === 'hard'
    ? 'folded 3D paper boxes and pyramids with a painted paper backdrop'
    : 'flat standing paper cut-outs with fold-over feet';
  return (
    `photo of a cute children's paper craft 3D diorama on a classroom wooden desk, made by a 4th grader, ${how}, ` +
    `colored paper and crayons, ground made of ${ground}, containing: ${names.join('; ')}, ` +
    'bright natural light, shallow depth of field, no text, no letters, no people in the photo'
  );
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
  return `Draw ${subjectFor(type, label, variant)} in exactly the same cute style as the reference image: same line weight, same flat pastel colors, same chibi proportions, same face style. ${STYLE}. Do not copy the characters of the reference, only its style.`;
}

export function previewPromptGemini(plan, level = 'easy') {
  return `${previewPrompt(plan, level)}. Landscape 3:2 image.`;
}

// ---------------------------------------------------------------- trang A4 do Gemini vẽ

const FOLDED = new Set(['house', 'school', 'mountain', 'car', 'bus', 'boat', 'traffic_light']);

/** Khoá cache trang sheet: gồm cả title (chữ in trên trang) nên khác previewKey. */
export async function sheetKey(plan, level, page) {
  const p = normalizePlan(plan);
  const h = await sha256Hex(JSON.stringify({ title: String(plan?.title || ''), ...p }));
  return `sheet:v1:gemini:${h.slice(0, 40)}:${level === 'hard' ? 'hard' : 'easy'}:${page === 2 ? 2 : 1}`;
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

export function sheetPrompt(plan, level = 'easy', page = 1) {
  const hard = level === 'hard';
  const pg = hard && page === 2 ? 2 : 1;
  const title = q(String(plan?.title || 'Mô hình của em')).toUpperCase();
  const labels = sheetPieces(plan, level, pg);
  const types = new Set((plan?.items || []).map((i) => i.type));
  const out = [];
  out.push(
    'A printable A4 portrait paper-craft cut-out template sheet for Vietnamese 4th-grade students, same layout style as the first reference image, characters drawn in the cute style of the second reference image. ' +
    'Do not copy the exact content of the reference images, only the layout style and the drawing style.'
  );
  out.push(
    `Top of the page: a full-width pale yellow header band containing the exact title "MẪU CẮT DÁN MÔ HÌNH 3D: ${title}" and, under it, the subtitle "Cắt theo nét liền —, Gấp theo nét đứt - - -, Bôi keo dán". ` +
    'Render all Vietnamese text exactly as written, with correct diacritics. Use no other text except the labels listed here.'
  );
  out.push(`Page ${pg} of ${hard ? 2 : 1}. Numbered parts, each with its exact Vietnamese label in capital letters: ${labels.map((l) => `"${l}"`).join(', ')}.`);
  if (!hard) {
    out.push(
      'Every detail is a flat standing card: the drawing cut out with a thin white outline that follows its shape (sticker style), with a small fold tab at its feet labelled "Gấp đế". ' +
      'The base (mô hình đế) is a plain rectangle with labelled placement boxes "Vị trí dán ..." for each detail. The name sign "BIỂN TÊN" is a small tent card showing the title and "Lớp: ......". Include a small legend box titled "Ký hiệu" explaining the solid cut line, dashed fold line and glue area.'
    );
  } else if (pg === 1) {
    out.push(
      'This page has the base (đế mô hình), the painted backdrop (phông nền) and the folded 3D pieces drawn as flat nets with dashed fold lines, solid cut lines and glue tabs labelled "Dán keo": ' +
      'a house is a box net (four connected walls with triangular gable ends) plus a roof net of two rectangles with tabs; a mountain is a pyramid net; a vehicle is a box net. ' +
      'Include a small legend box titled "Ký hiệu" (solid line = cut, dashed line = fold, hatched = glue).'
    );
  } else {
    out.push(
      'This page has the characters, trees, flowers and animals as flat standing cards with a white sticker outline and a fold tab labelled "Gấp đế", plus the name sign "BIỂN TÊN" as a tent card showing the title and "Lớp: ......".'
    );
  }
  if (types.has('custom')) out.push('Items that are not standard objects must still be drawn as a cute illustration matching their label; never leave an empty frame or a "draw it yourself" box.');
  out.push(
    'Bright pastel colors, white paper background, clear black outlines, no drop shadows, no watermark, no signature. Keep every element fully inside the page with at least 8mm margins. Portrait A4 proportions.'
  );
  return out.join('\n');
}
