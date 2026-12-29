// Che chữ theo mức, chữ cái đầu, so khớp giọng đọc. Thuần hàm (test được bằng node).
export const LEVEL_RATIO = { 0: 0, 1: 0.3, 2: 0.6, 3: 1, 4: 1 };

const CORE = /[^\p{L}\p{N}]/gu;
export const coreOf = (w) => String(w).replace(CORE, '');
export const normWord = (w) => coreOf(w).normalize('NFC').toLowerCase();

/** Chữ cái đầu (giữ dấu tiếng Việt, vd "Đường" → "Đ", "ước" → "ư"). */
export function initialOf(word) {
  const c = coreOf(String(word).normalize('NFC'));
  return c ? Array.from(c)[0] : '';
}

function hash(i, seed) {
  let x = (i + 1) * 2654435761 + seed * 40503;
  x = (x ^ (x >>> 15)) >>> 0;
  return x % 7;
}

/** Tách văn bản thành token từ (giữ dấu câu dính từ). */
export function tokenize(text) {
  return String(text).split(/\s+/).filter(Boolean).map((raw) => ({ raw, core: coreOf(raw) })).filter((t) => t.core || true);
}

/**
 * Trả về [{raw, hidden, initial}] cho một mức.
 * Mức 1–2 chọn tập từ ẩn ổn định (mức 2 ⊇ mức 1), ưu tiên từ khoá rồi từ dài.
 * Mức 3: ẩn hết, hiện chữ cái đầu. Mức 4: ẩn hết, không gợi ý.
 */
export function maskText(text, level, keywords = [], seed = 1) {
  const toks = tokenize(text);
  const words = toks.map((t, i) => ({ i, core: normWord(t.raw) })).filter((w) => w.core);
  const ratio = LEVEL_RATIO[level] ?? 0;
  const kw = new Set(keywords.flatMap((k) => String(k).split(/\s+/)).map(normWord).filter(Boolean));
  const k = Math.round(words.length * ratio);
  const rank = words
    .map((w) => ({ ...w, score: (kw.has(w.core) ? 100 : 0) + Math.min(w.core.length, 10) + hash(w.i, seed) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const hiddenSet = new Set(rank.slice(0, level >= 3 ? words.length : k).map((w) => w.i));
  return toks.map((t, i) => {
    const hidden = hiddenSet.has(i);
    return { raw: t.raw, hidden, initial: hidden && level === 3 ? initialOf(t.raw) : '' };
  });
}

/** Chuỗi chữ cái đầu: "Nước bay hơi" → "N b h". */
export const initialsLine = (text) => tokenize(text).map((t) => initialOf(t.raw) || t.raw).join(' ');

/** So khớp lời bé đọc (heard) với bài (expected) → [{word, ok}] theo từ của bài. */
export function compareSpeech(expected, heard) {
  const exp = tokenize(expected).map((t) => t.raw);
  const hs = new Set(tokenize(heard).map((t) => normWord(t.raw)).filter(Boolean));
  return exp.map((w) => ({ word: w, ok: !normWord(w) || hs.has(normWord(w)) }));
}

/** Chính tả cho ô điền: bỏ hoa/thường, khoảng trắng thừa. */
export const sameAnswer = (a, b) => normWord(a) === normWord(b) && normWord(a) !== '';

/* ---------- Tự che dần (bấm "Che thêm" ẩn thêm 20% số chữ) ---------- */
export const COVER_STEP = 0.2;

/** Thứ tự che các từ (chỉ số token có chữ/số), xáo ổn định theo seed để mỗi lần "Che thêm" giữ chữ đã che. */
export function coverOrder(text, seed = 1) {
  const idx = tokenize(text).map((t, i) => (normWord(t.raw) ? i : -1)).filter((i) => i >= 0);
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx;
}

/** Tập chỉ số token bị che ở bước `step` (0 = không che, 5 = che hết). */
export function coveredSet(text, step, seed = 1) {
  const order = coverOrder(text, seed);
  const n = Math.min(order.length, Math.round(order.length * Math.max(0, step) * COVER_STEP));
  return new Set(order.slice(0, n));
}
export const coverSteps = () => Math.round(1 / COVER_STEP);
