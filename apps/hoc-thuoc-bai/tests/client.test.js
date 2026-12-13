import test from 'node:test';
import assert from 'node:assert/strict';
import { maskText, initialOf, initialsLine, compareSpeech, sameAnswer } from '../public/js/mask.js';
import { newItem, review, nextDue, isDue, dueItems, dayStart, INTERVALS } from '../public/js/leitner.js';
import { buildPhases } from '../public/js/steps.js';

const TXT = 'Nước ở sông hồ biển bị Mặt Trời đun nóng và bay hơi lên cao rất nhanh';
const hiddenN = (lv, kw) => maskText(TXT, lv, kw).filter((t) => t.hidden).length;
const total = TXT.split(' ').length;

test('mask: tỉ lệ ẩn theo mức (0%, ~30%, ~60%, 100%)', () => {
  assert.equal(hiddenN(0), 0);
  assert.equal(hiddenN(1), Math.round(total * 0.3));
  assert.equal(hiddenN(2), Math.round(total * 0.6));
  assert.equal(hiddenN(3), total);
  assert.equal(hiddenN(4), total);
});

test('mask: mức 2 ẩn tất cả từ mức 1 đã ẩn và ưu tiên từ khoá', () => {
  const m1 = maskText(TXT, 1, ['bay hơi']);
  const m2 = maskText(TXT, 2, ['bay hơi']);
  m1.forEach((t, i) => { if (t.hidden) assert.ok(m2[i].hidden); });
  const idx = TXT.split(' ').map((w, i) => (['bay', 'hơi'].includes(w) ? i : -1)).filter((i) => i >= 0);
  idx.forEach((i) => assert.ok(m1[i].hidden, 'từ khoá phải bị ẩn ở mức 1'));
});

test('mask: mức 3 chỉ giữ chữ cái đầu có dấu tiếng Việt đúng; mức 4 không gợi ý', () => {
  const m = maskText('Đường ước ấm Ôn', 3);
  assert.deepEqual(m.map((t) => t.initial), ['Đ', 'ư', 'ấ', 'Ô']);
  assert.ok(maskText('Đường', 4).every((t) => t.initial === ''));
  assert.equal(initialOf('“Ơi,'), 'Ơ');
  assert.equal(initialOf('Ắ'.normalize('NFD')), 'Ắ');
  assert.equal(initialsLine('Nước bay hơi.'), 'N b h');
});

test('mask: dấu câu dính từ vẫn được ẩn, token giữ nguyên raw', () => {
  const m = maskText('Mưa rơi, nước chảy.', 3);
  assert.deepEqual(m.map((t) => t.raw), ['Mưa', 'rơi,', 'nước', 'chảy.']);
  assert.ok(m.every((t) => t.hidden));
});

test('compareSpeech / sameAnswer bỏ qua hoa thường và dấu câu', () => {
  assert.deepEqual(compareSpeech('Nước bay hơi.', 'nước bay').map((x) => x.ok), [true, true, false]);
  assert.ok(sameAnswer(' Tuần hoàn.', 'tuần hoàn.'));
  assert.ok(!sameAnswer('tuan hoan', 'tuần hoàn'));
});

test('Leitner: khoảng 1/3/7/14/30 ngày, đúng → lên hộp, sai → về hộp 1', () => {
  assert.deepEqual(INTERVALS, [1, 3, 7, 14, 30]);
  const t0 = new Date(2026, 11, 1, 20).getTime();
  const day = 86400000;
  let it = newItem('a', 'Bài', t0);
  assert.ok(!isDue(it, t0));
  assert.ok(isDue(it, t0 + day));
  it = review(it, 0.9, t0 + day);
  assert.equal(it.box, 2);
  assert.equal(nextDue(it), dayStart(t0 + day) + 3 * day);
  assert.ok(!isDue(it, t0 + 3 * day));
  assert.ok(isDue(it, t0 + 4 * day + 1));
  it = review(it, 0.9, t0 + 4 * day); assert.equal(it.box, 3);
  it = review(it, 0.2, t0 + 11 * day); assert.equal(it.box, 1);
  for (let i = 0; i < 8; i++) it = review(it, 1, t0 + (20 + i) * day);
  assert.equal(it.box, 5);
  assert.equal(it.reviews.length, 11);
});

test('dueItems lọc đúng bài đến hạn', () => {
  const t0 = new Date(2026, 11, 1, 9).getTime();
  const a = newItem('a', 'A', t0), b = newItem('b', 'B', t0 + 86400000 * 5);
  assert.deepEqual(dueItems([a, b], t0 + 86400000 * 2).map((x) => x.id), ['a']);
});

test('buildPhases: đoạn → ghép 2 → cả bài; chế độ ôn chỉ mức 4', () => {
  const ph = buildPhases(['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ph.map((p) => p.units.length), [5, 3, 1]);
  assert.deepEqual(ph[0].units[0].levels, [0, 1, 2, 3, 4]);
  assert.equal(ph[1].units[0].text, 'a b');
  assert.equal(ph[2].units[0].text, 'a b c d e');
  const r = buildPhases(['a', 'b', 'c'], true);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].units[1].levels, [4]);
});
