// Dựng trang in A4 (HTML + SVG theo mm).
import { HATCH_DEFS, esc, FONT } from './parts/kit.js';

const LEGEND =
  '<svg class="legend" viewBox="0 0 8 3" width="8mm" height="3mm"><line x1="0" y1="1.5" x2="8" y2="1.5" stroke="#222" stroke-width=".35"/></svg>';
const LEGEND_FOLD =
  '<svg class="legend" viewBox="0 0 8 3" width="8mm" height="3mm"><line x1="0" y1="1.5" x2="8" y2="1.5" stroke="#222" stroke-width=".3" stroke-dasharray="1.8 1.2"/></svg>';
const LEGEND_GLUE =
  '<svg class="legend" viewBox="0 0 8 4" width="7mm" height="3.5mm"><defs><pattern id="hatchL" width="1.2" height="1.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.2" stroke="#888" stroke-width=".25"/></pattern></defs><rect x=".2" y=".2" width="7.6" height="3.6" fill="#fff" stroke="#222" stroke-width=".25"/><rect x=".2" y=".2" width="7.6" height="3.6" fill="url(#hatchL)"/></svg>';

export function sheetHtml(variant, pageIdx) {
  const pg = variant.pages[pageIdx];
  const n = variant.pages.length;
  const lvl = variant.hard ? 'Khó ⭐⭐⭐' : 'Dễ ⭐';
  const title = `MẪU CẮT DÁN MÔ HÌNH 3D: ${variant.title}`.toUpperCase();
  const small = title.length > 44 ? ' small' : '';
  const body = pg.items
    .map(({ piece, x, y }) => {
      const fs = Math.max(2.6, Math.min(4.3, (piece.w + 3) / (piece.title.length * 0.58)));
      // nhãn dài quá ô thì cắt bằng "…" để không đè lên nhãn bên cạnh
      const maxCh = Math.max(4, Math.floor((piece.w + 3) / (fs * 0.58)));
      const label = piece.title.length > maxCh ? piece.title.slice(0, maxCh - 1).trimEnd() + '…' : piece.title;
      return (
        `<text x="${x}" y="${y - 2}" font-size="${fs.toFixed(2)}" font-weight="800" fill="#222" font-family="${FONT}">${esc(label)}</text>` +
        `<g transform="translate(${x},${y})">${piece.svg}</g>`
      );
    })
    .join('');
  return (
    `<section class="sheet${variant.outline ? ' outline' : ''}">` +
    `<svg class="sheet-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm">${HATCH_DEFS}${body}</svg>` +
    `<header class="sheet-head"><h1 class="${small}">${esc(title)}</h1>` +
    `<p>Mức ${lvl} • Trang ${pageIdx + 1}/${n} • Cắt theo nét liền ${LEGEND}, Gấp theo nét đứt ${LEGEND_FOLD}, Bôi keo dán ${LEGEND_GLUE}</p></header>` +
    `<footer class="sheet-foot">In đúng tỉ lệ 100% (không chọn "vừa trang")${variant.outline ? ' • Bé tự tô màu nhé!' : ''}</footer>` +
    `</section>`
  );
}

export function sheetsHtml(variant) {
  return variant.pages.map((_, i) => sheetHtml(variant, i)).join('');
}
