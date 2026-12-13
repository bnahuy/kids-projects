import test from 'node:test';
import assert from 'node:assert/strict';
import { maskFromRGBA, keepMainBlobs, bbox, dilate, traceOuter, polyArea, planSticker, lineArt, stickerSvg, simplifyClosed } from '../public/js/sticker.js';
import { checkMarkup } from './helpers.js';
import { getPart } from '../public/js/parts/index.js';

/** Ảnh nền trắng + đĩa màu + vài đốm nhiễu. */
function fakeSticker(w = 200, h = 200, shapes = [{ cx: 100, cy: 110, rx: 40, ry: 70 }]) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const s of shapes)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1) {
          const o = (y * w + x) * 4;
          data[o] = 230; data[o + 1] = 120; data[o + 2] = 140;
        }
  return { data, width: w, height: h };
}

test('mask + bbox + lọc nhiễu', () => {
  const img = fakeSticker();
  img.data[(5 * 200 + 5) * 4] = 0; // đốm 1px
  const m = keepMainBlobs(maskFromRGBA(img), 200, 200);
  assert.equal(m[5 * 200 + 5], 0);
  const b = bbox(m, 200, 200);
  assert.ok(b.x0 >= 59 && b.x1 <= 141 && b.y0 >= 39 && b.y1 <= 181);
});

test('dilate tăng đúng bán kính', () => {
  const m = new Uint8Array(21 * 21);
  m[10 * 21 + 10] = 1;
  const d = dilate(m, 21, 21, 4);
  assert.equal(d[10 * 21 + 14], 1);
  assert.equal(d[10 * 21 + 15], 0);
  assert.equal(d[14 * 21 + 14], 0); // chéo ngoài hình tròn
});

test('traceOuter: hình chữ nhật có lỗ -> chỉ lấy viền ngoài', () => {
  const w = 12, h = 12;
  const m = new Uint8Array(w * h);
  for (let y = 2; y < 10; y++) for (let x = 2; x < 10; x++) m[y * w + x] = 1;
  m[5 * w + 5] = 0;
  const p = traceOuter(m, w, h);
  assert.equal(Math.abs(polyArea(p)), 64);
});

test('planSticker: đường cắt nằm trong thẻ, có tab dưới chân, đường kín', () => {
  const spec = { boxW: 50, boxH: 70, tabH: 12, margin: 3, pxPerMm: 3 };
  const plan = planSticker(fakeSticker(), spec);
  assert.ok(plan);
  assert.match(plan.path, /^M[\d.,\- L]+ Z$/);
  const nums = [...plan.path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  assert.ok(nums.length > 20);
  for (const [x, y] of nums) {
    assert.ok(x >= -0.5 && x <= 50.5, 'x ' + x);
    assert.ok(y >= -0.5 && y <= 82.5, 'y ' + y);
  }
  assert.ok(Math.max(...nums.map((n) => n[1])) > 81, 'chạm đáy tab');
  // ảnh nằm sát đường gấp, đúng tỉ lệ
  assert.ok(Math.abs(plan.place.y + plan.place.h - 70) < 1e-6);
  assert.ok(plan.place.w <= 50 - 6 + 1e-6);
  assert.ok(Math.abs(plan.place.w / plan.place.h - plan.crop.w / plan.crop.h) < 1e-6);
  assert.equal(plan.tab.y, 70);
  // viền trắng ~3mm: đường cắt cách hình >= ~2.5mm ở bên trái
  const left = Math.min(...nums.filter(([, y]) => y > 20 && y < 60).map((n) => n[0]));
  assert.ok(plan.place.x - left > 2 && plan.place.x - left < 4.5, `offset ${plan.place.x - left}`);
});

test('planSticker: ảnh toàn trắng -> null (client dùng khung cũ)', () => {
  const w = 50, h = 50;
  const img = { data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h };
  assert.equal(planSticker(img, { boxW: 40, boxH: 40, tabH: 12 }), null);
});

test('planSticker: nhiều mảng (mẹ & bé) vẫn ra một đường bao', () => {
  const img = fakeSticker(240, 200, [{ cx: 70, cy: 100, rx: 30, ry: 80 }, { cx: 160, cy: 130, rx: 25, ry: 50 }]);
  const plan = planSticker(img, { boxW: 80, boxH: 60, tabH: 12 });
  assert.ok(plan);
  assert.equal((plan.path.match(/M/g) || []).length, 1);
});

test('simplifyClosed giảm điểm nhưng giữ hình', () => {
  const pts = [];
  for (let i = 0; i < 100; i++) pts.push([i, 0]);
  for (let i = 0; i < 100; i++) pts.push([100, i]);
  for (let i = 100; i > 0; i--) pts.push([i, 100]);
  for (let i = 100; i > 0; i--) pts.push([0, i]);
  const s = simplifyClosed(pts, 0.5);
  assert.ok(s.length <= 8);
  assert.ok(Math.abs(Math.abs(polyArea(s)) - 10000) < 50);
});

test('lineArt: nền trắng, viền tối thành nét, mảng màu nhạt thành trắng', () => {
  const w = 30, h = 30;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 5; y < 25; y++) for (let x = 5; x < 25; x++) { const o = (y * w + x) * 4; data[o] = 250; data[o + 1] = 200; data[o + 2] = 200; }
  for (let x = 5; x < 25; x++) { const o = (5 * w + x) * 4; data[o] = 90; data[o + 1] = 60; data[o + 2] = 40; }
  const la = lineArt({ data, width: w, height: h });
  const px = (x, y) => la.data[(y * w + x) * 4];
  assert.equal(px(15, 15), 255); // giữa mảng màu -> trắng
  assert.ok(px(15, 5) < 100); // viền
  assert.equal(px(1, 1), 255);
});

test('stickerSvg hợp lệ (cân thẻ, không NaN)', () => {
  const plan = planSticker(fakeSticker(), { boxW: 50, boxH: 70, tabH: 12 });
  checkMarkup(stickerSvg(plan, 'data:image/png;base64,AAAA', { glue: true, tabText: 'Dán keo' }));
});

test('part có sticker: gắn data-stk, giữ kích thước; flat vẫn là SVG đầy đủ', () => {
  const p = getPart('person').flat({ label: 'Mẹ', variant: 'adult', s: 1 });
  assert.match(p.svg, /data-stk="person"/);
  assert.match(p.svg, /data-label="Mẹ"/);
  assert.match(p.svg, /data-bw="[\d.]+" data-bh="[\d.]+" data-tab="12"/);
  checkMarkup(p.svg);
  const n = getPart('person').net({ label: 'Bé', variant: 'child' });
  assert.match(n[0].svg, /data-glue="1"/);
  assert.doesNotMatch(getPart('house').flat({}).svg, /data-stk/);
  assert.doesNotMatch(getPart('person').flat({ noSticker: true }).svg, /data-stk/);
});
