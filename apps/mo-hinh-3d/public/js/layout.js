// Xếp các chi tiết (mm) vào các trang A4 theo hàng (shelf packing).
export const PAGE = { w: 210, h: 297, margin: 10, top: 33, bottom: 289, labelH: 7, gap: 4 };

/**
 * pieces: [{id,title,w,h,svg,page?:1}] -> pages: [{items:[{piece,x,y}]}]
 * piece.page === 1 => bắt buộc ở trang 1; opts.itemsFromPage2 => các chi tiết còn lại bắt đầu từ trang 2.
 */
export function layoutPieces(pieces, opts = {}) {
  const maxW = PAGE.w - PAGE.margin * 2;
  const pages = [];
  const newPage = () => {
    const p = { shelves: [], items: [], y: PAGE.top };
    pages.push(p);
    return p;
  };
  const tryPlace = (page, piece) => {
    const need = piece.h + PAGE.labelH;
    for (const sh of page.shelves) {
      if (need <= sh.h && sh.used + piece.w <= maxW) {
        place(page, sh, piece);
        return true;
      }
    }
    if (page.y + need <= PAGE.bottom) {
      const sh = { y: page.y, h: need, used: 0 };
      page.shelves.push(sh);
      page.y += need + PAGE.gap;
      place(page, sh, piece);
      return true;
    }
    return false;
  };
  const place = (page, sh, piece) => {
    page.items.push({ piece, x: PAGE.margin + sh.used, y: sh.y + PAGE.labelH });
    sh.used += piece.w + PAGE.gap;
  };
  const first = pieces.filter((p) => p.page === 1);
  const rest = pieces.filter((p) => p.page !== 1).map((p, i) => ({ p, i })).sort((a, b) => b.p.h - a.p.h || a.i - b.i).map((x) => x.p);
  newPage();
  for (const p of first) if (!tryPlace(pages[0], p)) throw new Error('Không đủ chỗ trang 1 cho ' + p.id);
  let startIdx = 0;
  if (opts.itemsFromPage2 && rest.length) {
    newPage();
    startIdx = 1;
  }
  for (const p of rest) {
    if (p.w > maxW + 0.01) throw new Error('Chi tiết quá rộng: ' + p.id);
    let ok = false;
    for (let i = startIdx; i < pages.length && !ok; i++) ok = tryPlace(pages[i], p);
    if (!ok) {
      const np = newPage();
      if (!tryPlace(np, p)) throw new Error('Chi tiết quá lớn cho trang A4: ' + p.id + ' ' + p.w + 'x' + p.h);
    }
  }
  return pages.filter((p) => p.items.length).map((p) => ({ items: p.items }));
}
