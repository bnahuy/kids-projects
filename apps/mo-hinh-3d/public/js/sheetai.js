// Trang A4 do Gemini vẽ: URL, tải (qua fetchBlob), đổi sang tranh nét, dựng HTML trang in.
import { fetchBlob, lineArt } from './sticker.js';

export const SHEET_WAIT = 'Đang vẽ trang cắt dán… (khoảng 20–40 giây)';
export const SHEET_FALLBACK_NOTE = 'Chưa vẽ được trang bằng AI nên mình dùng trang vẽ sẵn nhé';

/** Số trang A4 do AI vẽ: Dễ 1, Khó 2. */
export const aiPageCount = (level) => (level === 'hard' ? 2 : 1);

export function sheetUrl(planParam, level, page, regen = false) {
  return `/api/img/sheet?level=${level}&page=${page}&plan=${planParam}${regen ? '&regen=1' : ''}`;
}

/** Tải một trang; trả {blob,url} hoặc null (hết lượt/lỗi -> dùng trang code). */
export async function loadSheet(planParam, level, page, regen = false) {
  const r = await fetchBlob(sheetUrl(planParam, level, page, regen));
  return r ? { blob: r.blob, url: URL.createObjectURL(r.blob) } : null;
}

/** Ảnh sheet -> tranh nét (canvas, không tốn lượt AI). Trả object URL PNG. */
export async function sheetToOutline(blob, maxSide = 1600) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  // dark thấp hơn sticker: giữ chữ và nét đen đậm, bỏ màu pastel
  const out = lineArt(ctx.getImageData(0, 0, c.width, c.height), { dark: 120, edge: 70 });
  ctx.putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
  const blobOut = await new Promise((res) => c.toBlob(res, 'image/png'));
  return URL.createObjectURL(blobOut);
}

export function skeletonHtml(n, msg = SHEET_WAIT) {
  return Array.from({ length: n }, (_, i) =>
    `<section class="sheet sheet-ai sheet-skel" data-page="${i + 1}"><div class="skel-msg"><div class="bounce">🖍️</div><p>${msg}</p><p class="skel-prog" data-prog>Trang ${i + 1}/${n}: đang vẽ…</p></div></section>`).join('');
}

export function aiSheetHtml(urls, title) {
  return urls.map((u, i) => `<section class="sheet sheet-ai" data-page="${i + 1}"><img src="${u}" alt="Trang cắt dán ${i + 1}: ${String(title).replace(/[<>"&]/g, '')}"></section>`).join('');
}
