// "Mẫu có sẵn": khớp tiêu đề bé gõ với mẫu đã tạo, dựng HTML lưới thẻ.
import { cleanTitle } from './planner.js';

export const foldTitle = (s) =>
  String(s ?? '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Mục gallery có tiêu đề (sau cleanTitle, không dấu, chữ thường) trùng với đầu vào, hoặc null. */
export function findGalleryMatch(text, list) {
  const t = foldTitle(cleanTitle(text));
  if (!t || !Array.isArray(list)) return null;
  return list.find((g) => foldTitle(g.title) === t) || null;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function galleryCardHtml(g) {
  const thumb = g.has?.previewEasy
    ? `<img src="/api/img/preview?level=easy&id=${encodeURIComponent(g.id)}" alt="" loading="lazy" decoding="async">`
    : '<span class="g-ph" aria-hidden="true">🏠</span>';
  return `<button type="button" class="g-card" data-gid="${esc(g.id)}"><span class="g-img">${thumb}</span><span class="g-title">${esc(g.title)}</span>${g.has?.sheetEasy1 ? '<span class="g-tag">🖨️ Có trang in</span>' : ''}</button>`;
}

export const galleryHtml = (list) => list.map(galleryCardHtml).join('');
