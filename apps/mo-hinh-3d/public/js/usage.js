// Chip "Hôm nay: 11/16 hình AI · làm mới lúc 7:00" ở góc dưới.
export const EXHAUSTED_TEXT = 'Hết lượt hôm nay, dùng mẫu có sẵn nhé';

/** 00:00 UTC kế tiếp -> giờ Việt Nam (UTC+7) dạng "7:00". */
export function vnResetTime(resetAt) {
  const d = new Date(resetAt);
  if (Number.isNaN(d.getTime())) return '7:00';
  const v = new Date(d.getTime() + 7 * 3600e3);
  return `${v.getUTCHours()}:${String(v.getUTCMinutes()).padStart(2, '0')}`;
}

/** usage = {gemini:{used,cap}, flux:{used,cap}, resetAt} -> {text, level:'ok'|'warn'|'full', used, cap} hoặc null (không có AI). */
export function usageView(u) {
  if (!u) return null;
  const g = u.gemini || { used: 0, cap: 0 };
  const f = u.flux || { used: 0, cap: 0 };
  const gemLeft = g.cap > 0 && g.used < g.cap;
  const p = gemLeft || !(f.cap > 0) ? g : f;
  if (!(p.cap > 0)) return null;
  const ratio = p.used / p.cap;
  const full = !gemLeft && !(f.cap > 0 && f.used < f.cap);
  const level = full ? 'full' : ratio >= 0.7 ? 'warn' : 'ok';
  const text = full ? `🎨 ${EXHAUSTED_TEXT}` : `🎨 Hôm nay: ${p.used}/${p.cap} hình AI · làm mới lúc ${vnResetTime(u.resetAt)}`;
  return { text, level, used: p.used, cap: p.cap };
}

/** Gộp số đếm mới (từ header x-quota-used) vào usage hiện tại. */
export function mergeQuota(u, provider, used, cap) {
  if (!u || (provider !== 'gemini' && provider !== 'flux') || !Number.isFinite(used)) return u;
  return { ...u, [provider]: { used, cap: Number.isFinite(cap) ? cap : u[provider]?.cap || 0 } };
}
