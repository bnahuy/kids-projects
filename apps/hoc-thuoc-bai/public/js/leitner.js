// Ôn cách quãng kiểu Leitner: hộp 1..5 → ôn lại sau 1, 3, 7, 14, 30 ngày.
export const INTERVALS = [1, 3, 7, 14, 30];
export const GOOD = 0.7;
const DAY = 86400000;

export const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function newItem(id, title, now = Date.now()) {
  return { id, title, createdAt: now, reviews: [], box: 1 };
}

/** Thời điểm (đầu ngày) đến hạn ôn kế tiếp. */
export function nextDue(item) {
  const last = item.reviews.length ? item.reviews[item.reviews.length - 1].at : item.createdAt;
  return dayStart(last) + INTERVALS[Math.min(Math.max(item.box, 1), 5) - 1] * DAY;
}

export const isDue = (item, now = Date.now()) => nextDue(item) <= dayStart(now);
export const dueItems = (items, now = Date.now()) => items.filter((it) => isDue(it, now));

/** Ghi kết quả buổi ôn (score 0..1). Trả item mới (không sửa item cũ). */
export function review(item, score, now = Date.now()) {
  const good = score >= GOOD;
  return { ...item, box: good ? Math.min(5, item.box + 1) : 1, reviews: [...item.reviews, { at: now, score: Math.round(score * 100) / 100 }] };
}

export function daysUntilDue(item, now = Date.now()) {
  return Math.max(0, Math.ceil((nextDue(item) - dayStart(now)) / DAY));
}
