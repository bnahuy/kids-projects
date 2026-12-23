import { newItem, review } from './leitner.js';

const KEY = 'htb.v1';
const mem = {};
const ls = () => { try { return globalThis.localStorage; } catch { return null; } };

export function loadAll() {
  try { return JSON.parse((ls() ? ls().getItem(KEY) : mem[KEY]) || '[]'); } catch { return []; }
}
function saveAll(list) {
  const s = JSON.stringify(list);
  try { if (ls()) ls().setItem(KEY, s); else mem[KEY] = s; } catch { mem[KEY] = s; }
}

export function addLesson(lesson, now = Date.now()) {
  const id = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const item = { ...newItem(id, lesson.title, now), lesson, emoji: lesson.emoji, subject: lesson.subject };
  saveAll([item, ...loadAll()]);
  return item;
}
export const getLesson = (id) => loadAll().find((x) => x.id === id) || null;
export function recordReview(id, score, now = Date.now()) {
  saveAll(loadAll().map((x) => (x.id === id ? { ...review(x, score, now), lesson: x.lesson, emoji: x.emoji, subject: x.subject } : x)));
}
export const removeLesson = (id) => saveAll(loadAll().filter((x) => x.id !== id));
export const exportJson = () => JSON.stringify({ app: 'hoc-thuoc-bai', v: 1, items: loadAll() });
export function importJson(str) {
  const data = JSON.parse(str);
  if (data?.app !== 'hoc-thuoc-bai' || !Array.isArray(data.items)) throw new Error('bad file');
  const have = new Set(loadAll().map((x) => x.id));
  // Chỉ nhận id chữ thường + số và hộp 1..5, để file sao lưu lạ không chèn được HTML vào trang.
  const add = data.items
    .filter((x) => typeof x?.id === 'string' && /^[a-z0-9]{1,24}$/.test(x.id) && Array.isArray(x?.lesson?.chunks) && !have.has(x.id))
    .map((x) => ({ ...x, box: Math.min(5, Math.max(1, Number.parseInt(x.box, 10) || 1)) }));
  saveAll([...add, ...loadAll()]);
  return add.length;
}
