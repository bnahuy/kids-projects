// Ảnh xem trước mô hình hoàn chỉnh (SVG, nhìn nghiêng kiểu diorama).
import { getPart, itemOpts } from './parts/index.js';
import { GROUND_COLORS } from './parts/kit.js';

const SKY = { day: '#c6e9ff', rain: '#c9d3dc', night: '#232c5c', none: '#eaf6ff' };

export function renderPreview(variant) {
  const { plan } = variant;
  const W = 420, H = 300;
  const gc = GROUND_COLORS[variant.ground] || GROUND_COLORS.grass;
  const hard = variant.hard;
  const vy = variant.backdrop ? 0 : 70;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${vy} ${W} ${H - vy}" role="img" aria-label="Xem trước mô hình ${hard ? 'Khó' : 'Dễ'}">`;
  s += `<rect y="${vy}" width="${W}" height="${H - vy}" rx="18" fill="${variant.backdrop ? '#fff7e8' : '#f6fbff'}"/>`;
  if (variant.backdrop) {
    const sky = SKY[variant.sky] || SKY.day;
    if (variant.shoebox) s += `<polygon points="60,36 60,156 8,262 8,120" fill="#e9d3ae" stroke="#b8905a" stroke-width="1.5"/><polygon points="360,36 360,156 412,262 412,120" fill="#dcc298" stroke="#b8905a" stroke-width="1.5"/>`;
    s += `<rect x="60" y="36" width="300" height="120" fill="${sky}" stroke="${variant.shoebox ? '#b8905a' : '#9ab'}" stroke-width="1.5"/>`;
    if (variant.sky === 'night') for (let i = 0; i < 18; i++) s += `<circle cx="${70 + ((i * 53) % 280)}" cy="${44 + ((i * 37) % 100)}" r="1.3" fill="#fff"/>`;
    if (variant.sky === 'rain') for (let i = 0; i < 26; i++) s += `<path d="M${90 + ((i * 47) % 240)},${56 + ((i * 29) % 90)} l-2,6" stroke="#5a8fc0" stroke-width="1.2" stroke-linecap="round"/>`;
  }
  s += `<polygon points="52,148 368,148 412,260 8,260" fill="#d8b27a"/>`;
  s += `<polygon points="10,260 410,260 410,272 10,272" fill="#b8905a"/>`;
  s += `<polygon points="60,156 360,156 400,252 20,252" fill="${gc}"/>`;
  const xl = (y) => 60 - (y - 156) * (40 / 96);
  const xr = (y) => 360 + (y - 156) * (40 / 96);
  const list = [...variant.placements].sort((a, b) => {
    const ga = getPart(a.type).ground ? 0 : 1;
    const gb = getPart(b.type).ground ? 0 : 1;
    return ga - gb || a.ny - b.ny || a.nx - b.nx;
  });
  for (const inst of list) {
    const part = getPart(inst.type);
    const p = part.preview(itemOpts(inst, { hard, title: plan.title }));
    const fy = 156 + (0.12 + inst.ny * 0.9) * 96;
    const fx = xl(fy) + (xr(fy) - xl(fy)) * inst.nx;
    const sc = 0.82 + 0.3 * inst.ny;
    let k = 1.3 * sc;
    if (inst.type === 'sign') k *= 1.5;
    if (part.ground) {
      const gw = p.w * 0.9 * sc * 0.9;
      s += `<g transform="translate(${(fx - gw / 2).toFixed(1)},${(fy - p.h * 0.3 * sc * 0.9).toFixed(1)}) scale(${(gw / p.w).toFixed(3)},${(gw / p.w * 0.35).toFixed(3)})">${p.svg}</g>`;
    } else {
      const w = p.w * k, h = p.h * k;
      s += `<ellipse cx="${fx.toFixed(1)}" cy="${(fy + 1).toFixed(1)}" rx="${(w * 0.4).toFixed(1)}" ry="${(w * 0.08 + 1).toFixed(1)}" fill="#000" opacity=".12"/>`;
      s += `<svg x="${(fx - w / 2).toFixed(1)}" y="${(fy - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="0 0 ${p.w} ${p.h}" overflow="visible">${p.svg}</svg>`;
    }
  }
  s += '</svg>';
  return s;
}
