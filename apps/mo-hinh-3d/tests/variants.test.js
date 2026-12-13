import test from 'node:test';
import assert from 'node:assert/strict';
import { planFromText, EXAMPLES } from '../public/js/planner.js';
import { buildVariants } from '../public/js/variants.js';
import { sheetsHtml } from '../public/js/sheet.js';
import { renderPreview } from '../public/js/preview.js';
import { PAGE } from '../public/js/layout.js';
import { checkMarkup } from './helpers.js';

const texts = [...EXAMPLES.map((e) => e.text), 'con mèo và cái diều', 'xe buýt và đường', 'khủng long ở sa mạc'];

for (const t of texts) {
  for (const outline of [false, true]) {
    test(`${t} (${outline ? 'in nét' : 'màu'}): Dễ 1 trang, Khó 2-3 trang, không tràn A4`, () => {
      const v = buildVariants(planFromText(t), { outline });
      assert.equal(v.easy.pages.length, 1, 'Dễ phải 1 trang');
      assert.ok(v.easy.partCount <= 6, 'Dễ tối đa 6 chi tiết, có ' + v.easy.partCount);
      assert.ok(v.hard.pages.length >= 2 && v.hard.pages.length <= 3, 'Khó 2-3 trang, có ' + v.hard.pages.length);
      for (const variant of [v.easy, v.hard]) {
        for (const pg of variant.pages) {
          for (const { piece, x, y } of pg.items) {
            assert.ok(x >= PAGE.margin - 0.01 && x + piece.w <= PAGE.w - PAGE.margin + 0.01, `${piece.id} tràn ngang: x=${x} w=${piece.w}`);
            assert.ok(y >= PAGE.top && y + piece.h <= PAGE.h - 5, `${piece.id} tràn dọc: y=${y} h=${piece.h}`);
          }
          // không chồng lấn
          const r = pg.items.map(({ piece, x, y }) => [x, y - 6, x + piece.w, y + piece.h]);
          for (let i = 0; i < r.length; i++)
            for (let j = i + 1; j < r.length; j++) {
              const [a, b] = [r[i], r[j]];
              assert.ok(a[2] <= b[0] + 0.01 || b[2] <= a[0] + 0.01 || a[3] <= b[1] + 0.01 || b[3] <= a[1] + 0.01, `chồng lấn ${i}/${j}`);
            }
        }
        assert.ok(variant.minutes.color >= 10 && variant.minutes.color % 5 === 0);
        assert.ok(variant.minutes.outline >= variant.minutes.color);
        assert.ok(variant.materials.length >= 6);
        assert.ok(variant.steps.length >= 5);
        assert.ok(variant.materials.some((m) => m.key === 'scissors'));
        assert.match(variant.safety, /bố mẹ/);
        checkMarkup(sheetsHtml(variant));
        checkMarkup(renderPreview(variant));
      }
      assert.ok(v.hard.minutes.color > v.easy.minutes.color);
    });
  }
}

test('Khó có phông nền và hộp giày khi diorama/mưa', () => {
  const v = buildVariants(planFromText('Vòng tuần hoàn của nước'));
  assert.ok(v.hard.backdrop);
  assert.ok(v.hard.materials.some((m) => m.key === 'shoebox'));
  assert.ok(!buildVariants(planFromText('Vẻ đẹp trong cuộc sống')).hard.materials.some((m) => m.key === 'shoebox'));
});

test('Khó của "Vẻ đẹp trong cuộc sống" có lưới nhà + mái + cây cài rãnh', () => {
  const v = buildVariants(planFromText('Vẻ đẹp trong cuộc sống')).hard;
  const titles = v.pieces.map((p) => p.title).join('|');
  assert.match(titles, /THÂN NHÀ/);
  assert.match(titles, /MÁI NHÀ/);
  assert.match(titles, /CÂY XANH · A/);
  assert.match(titles, /CÂY XANH · B/);
  assert.match(titles, /BIỂN TÊN/);
});

test('thời gian in nét tăng ~30%', () => {
  const e = buildVariants(planFromText('Vẻ đẹp trong cuộc sống')).easy;
  assert.ok(e.minutes.outline > e.minutes.color);
});
