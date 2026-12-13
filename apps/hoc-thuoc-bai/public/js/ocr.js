import { loadScript } from './util.js';

const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

/** Đọc file ảnh → canvas đã xoay theo EXIF, resize ≤ 2000px. */
export async function fileToCanvas(file, max = 2000) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  }
  const w0 = bmp.width, h0 = bmp.height;
  const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/** Xám + kéo giãn tương phản (cho Tesseract). Trả canvas mới. */
export function preprocess(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const hist = new Array(256).fill(0);
  for (let i = 0; i < d.length; i += 4) { const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); d[i] = g; hist[g]++; }
  const total = d.length / 4;
  let lo = 0, hi = 255, acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > total * 0.02) { lo = i; break; } }
  acc = 0;
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > total * 0.02) { hi = i; break; } }
  const span = Math.max(30, hi - lo);
  for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / span)); d[i] = d[i + 1] = d[i + 2] = v; }
  ctx.putImageData(img, 0, 0);
  return c;
}

export async function tesseractRead(canvas, onProgress) {
  await loadScript(TESS, 12000);
  const r = await window.Tesseract.recognize(preprocess(canvas), 'vie', { logger: (m) => { if (m.status === 'recognizing text') onProgress?.(m.progress); } });
  return r.data.text.trim();
}

/** JPEG ≤ 1.5MB (giảm cỡ/chất lượng dần). */
export function canvasToJpegDataUrl(canvas, limit = 1.5 * 1024 * 1024) {
  let scale = Math.min(1, 1600 / Math.max(canvas.width, canvas.height));
  let q = 0.85;
  for (let i = 0; i < 8; i++) {
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * scale); c.height = Math.round(canvas.height * scale);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length * 0.75 <= limit * 0.95) return url;
    scale *= 0.8; q = Math.max(0.6, q - 0.05);
  }
  throw new Error('Ảnh quá lớn');
}
