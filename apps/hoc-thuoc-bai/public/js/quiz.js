// Câu đố trắc nghiệm tạo từ chính bài học bằng quy tắc, chạy hoàn toàn trên máy (không gọi AI, không gửi gì đi).
// Mỗi câu: một câu nguyên văn trong bài, che một cụm quan trọng; 4 đáp án gồm đáp án đúng + 3 cụm cùng loại lấy từ bài.
import { normWord } from './mask.js';

const STOP = new Set(('và của là có các những một được cho với trong khi thì mà này đó nên cũng đã đang sẽ rất ở từ đến ra vào lên xuống '
  + 'như để bị do vì nếu không chưa còn lại hay hoặc nhưng thế nào gì ai đâu bao người cái con chiếc ta chúng em tôi mình nó họ '
  + 'nhiều ít mỗi mọi tất cả việc sự điều theo về trên dưới sau trước giữa ngoài qua lúc nơi rồi đều chỉ khoảng gần chừng tại bởi lắm quá hơn nhất').split(' '));

const hasDigit = (w) => /\p{N}/u.test(w);
const isUpper = (w) => { const c = Array.from(String(w).replace(/^[^\p{L}\p{N}]+/u, ''))[0]; return !!c && c !== c.toLowerCase(); };
const cleanEdge = (w) => String(w).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const normPhrase = (p) => String(p).split(/\s+/).map(normWord).filter(Boolean).join(' ');

/** Tách câu, giữ nguyên văn. */
export function splitSentences(text) {
  // Chỉ cắt ở dấu câu đứng trước khoảng trắng/xuống dòng, để "1.149" hay "3,5" không bị cắt đôi.
  return String(text).split(/\n+|(?<=[.!?;])\s+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.split(' ').length >= 4);
}

/**
 * Tìm các cụm có thể che trong một câu: số, tên riêng (chữ hoa liền nhau), từ khoá của bài, cụm 2 tiếng có nghĩa.
 * Trả về [{start, len, text, kind}] (start/len theo token tách bằng khoảng trắng).
 */
export function candidates(sentence, keywords = []) {
  const toks = sentence.split(' ');
  const out = [];
  const used = new Set();
  const push = (start, len, kind) => {
    for (let i = start; i < start + len; i++) if (used.has(i)) return;
    let text = cleanEdge(toks.slice(start, start + len).join(' '));
    // Cụm thường ở đầu câu: viết thường chữ đầu để làm đáp án không lộ vị trí.
    if (kind !== 'name' && start === 0 && !isUpper(toks[1] || '')) text = text.charAt(0).toLowerCase() + text.slice(1);
    if (!text) return;
    for (let i = start; i < start + len; i++) used.add(i);
    out.push({ start, len, text, kind });
  };
  // Số (1.149, 1945, 3/4…), kèm luôn chữ đơn vị liền sau nếu có (km, mét, năm…) thì vẫn chỉ che phần số.
  toks.forEach((w, i) => { if (hasDigit(w) && cleanEdge(w)) push(i, 1, 'num'); });
  // Tên riêng: ≥2 tiếng viết hoa liền nhau, hoặc 1 tiếng viết hoa không đứng đầu câu.
  for (let i = 0; i < toks.length;) {
    let j = i;
    while (j < toks.length && isUpper(toks[j]) && !hasDigit(toks[j]) && cleanEdge(toks[j])) {
      j++;
      if (j > i && /[,:;.!?)"”]$/.test(toks[j - 1])) break;
    }
    // 1 tiếng viết hoa giữa câu chỉ tính là tên khi đứng cuối câu hoặc trước dấu câu (vd "đến Huế."),
    // vì "Tuyên ngôn…", "Quảng trường…" thường là đầu một cụm dài, che 1 tiếng sẽ khó hiểu.
    const single = j - i === 1 && i > 0 && (j >= toks.length || /[,;:.!?)"”]$/.test(toks[i]));
    if (j - i >= 2 || single) push(i, Math.min(j - i, 4), 'name');
    i = Math.max(j, i + 1);
  }
  // Từ khoá AI đã tách (nếu khớp nguyên văn trong câu).
  const low = toks.map(normWord);
  for (const k of keywords) {
    const kt = String(k).split(/\s+/).map(normWord).filter(Boolean);
    if (!kt.length || kt.length > 4) continue;
    for (let i = 0; i + kt.length <= low.length; i++) {
      if (kt.every((w, d) => low[i + d] === w)) { push(i, kt.length, 'key'); break; }
    }
  }
  // Cụm 2 tiếng không phải hư từ (vd "bay hơi", "đồng bằng").
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = low[i], b = low[i + 1];
    if (a && b && !STOP.has(a) && !STOP.has(b) && a.length + b.length >= 5 && !/[,;:.!?]$/.test(toks[i])
      && !isUpper(toks[i + 1]) && (i === 0 || !isUpper(toks[i])) && !hasDigit(toks[i] + toks[i + 1])) push(i, 2, 'word');
  }
  return out;
}

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const shuffleR = (a, r) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

/** Số gần giống để làm đáp án nhiễu khi bài có ít số (giữ kiểu viết: dấu chấm nghìn, phần chữ đi kèm). */
export function numberVariants(text) {
  const m = String(text).match(/\d[\d.,]*/);
  if (!m) return [];
  const raw = m[0];
  const sep = /\d\.\d{3}(\D|$)/.test(raw) ? '.' : '';
  const n = Number(raw.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return [];
  const fmt = (v) => { const s = String(Math.round(v)); return sep ? s.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : s; };
  const isYear = n >= 1000 && n <= 2100 && !sep;
  const vals = isYear ? [n - 10, n + 10, n - 5, n + 20] : n < 20 ? [n + 1, n - 1, n + 2, n * 2] : [n * 2, n / 2, n + Math.round(n / 4), n - Math.round(n / 4)];
  return [...new Set(vals.filter((v) => v > 0 && Math.round(v) !== Math.round(n)).map((v) => text.replace(raw, fmt(v))))];
}

/**
 * Tạo tối đa `count` câu đố 4 đáp án từ lesson ({chunks, keyIdeas}).
 * Trả về [{q, choices, answer, source, kind}] — source là đoạn bài chứa câu, để hiện lại khi bé chọn sai.
 */
export function buildQuiz(lesson, { count = 5, seed = Date.now() } = {}) {
  const r = rng(seed);
  const chunks = (lesson.chunks || []).map(String).filter(Boolean);
  const keywords = (lesson.keyIdeas || []).flatMap((k) => k.keywords || []);
  const items = [];
  chunks.forEach((chunk, ci) => splitSentences(chunk).forEach((s) => candidates(s, keywords).forEach((c) => items.push({ ...c, sentence: s, ci }))));
  if (!items.length) return [];
  const pool = { num: [], name: [], key: [], word: [] };
  const seen = new Set();
  for (const it of items) { const k = normPhrase(it.text); if (!seen.has(it.kind + k)) { seen.add(it.kind + k); pool[it.kind].push(it.text); } }
  const allTexts = [...new Set(items.map((i) => i.text))];
  const prio = { num: 4, name: 3, key: 3, word: 1 };
  const order = shuffleR(items, r).sort((a, b) => prio[b.kind] - prio[a.kind]);
  const out = [];
  const usedSent = new Set(), usedAns = new Set(), usedChunk = new Map();
  for (const pass of [1, 2]) {
    for (const it of order) {
      if (out.length >= count) break;
      const ak = normPhrase(it.text);
      if (usedSent.has(it.sentence) || usedAns.has(ak)) continue;
      if (pass === 1 && (usedChunk.get(it.ci) || 0) >= 1 && chunks.length > 1) continue;
      const isYear = (t) => /^(1[0-9]{3}|20[0-9]{2})$/.test(cleanEdge(t));
      const sameKind = it.kind === 'key' || it.kind === 'word' ? [...pool.key, ...pool.word]
        : it.kind === 'num' ? pool.num.filter((t) => isYear(t) === isYear(it.text)) : pool[it.kind];
      let wrong = shuffleR(sameKind.filter((t) => normPhrase(t) !== ak && !it.sentence.toLowerCase().includes(t.toLowerCase())), r);
      if (it.kind === 'num' && wrong.length < 3) wrong = [...wrong, ...shuffleR(numberVariants(it.text), r)];
      if (wrong.length < 3 && it.kind !== 'num') wrong = [...wrong, ...shuffleR(allTexts.filter((t) => normPhrase(t) !== ak && !hasDigit(t)), r)];
      const picks = [];
      for (const w of wrong) { if (picks.length >= 3) break; if (!picks.some((p) => normPhrase(p) === normPhrase(w))) picks.push(w); }
      if (picks.length < 2) continue;
      const toks = it.sentence.split(' ');
      const lead = toks[it.start].match(/^[^\p{L}\p{N}]*/u)[0];
      const tail = toks[it.start + it.len - 1].match(/[^\p{L}\p{N}]*$/u)[0];
      const q = [...toks.slice(0, it.start), `${lead}___${tail}`, ...toks.slice(it.start + it.len)].join(' ');
      const choices = shuffleR([it.text, ...picks], r);
      out.push({ q, choices, answer: choices.indexOf(it.text), source: chunks[it.ci], kind: it.kind, text: it.text });
      usedSent.add(it.sentence); usedAns.add(ak); usedChunk.set(it.ci, (usedChunk.get(it.ci) || 0) + 1);
    }
  }
  return out;
}
