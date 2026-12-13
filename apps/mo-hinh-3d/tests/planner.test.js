import test from 'node:test';
import assert from 'node:assert/strict';
import { planFromText, sanitizePlan, normalize, EXAMPLES, PRESETS, TYPES } from '../public/js/planner.js';

test('normalize bỏ dấu', () => {
  assert.equal(normalize('Vòng tuần hoàn của Nước!').trim(), 'vong tuan hoan cua nuoc');
});

const EXPECT = {
  'Vẻ đẹp trong cuộc sống': ['house', 'tree', 'person', 'flower'],
  'vong tuan hoan cua nuoc': ['mountain', 'cloud', 'sun', 'rain', 'river'],
  'Ngôi trường của em': ['school'],
  'An toàn giao thông': ['traffic_light', 'car', 'road'],
  'Thế giới đáy biển': ['coral', 'seaweed', 'animal'],
  'Làng quê yên bình': ['house', 'river'],
  'Thành phố của em': ['house', 'car', 'bus'],
  'Rừng xanh và động vật': ['tree', 'animal'],
  'Hệ mặt trời': ['sun', 'planet', 'moon'],
};

for (const [text, types] of Object.entries(EXPECT)) {
  test('preset: ' + text, () => {
    const p = planFromText(text);
    assert.ok(p.preset, 'phải khớp preset');
    for (const t of types) assert.ok(p.items.some((i) => i.type === t), `thiếu ${t}`);
    assert.ok(p.items.every((i) => TYPES.includes(i.type)));
    assert.ok(p.title.length > 0);
  });
}

test('mọi ví dụ trên màn hình đều khớp preset', () => {
  for (const e of EXAMPLES) assert.ok(planFromText(e.text).preset, e.text);
  assert.equal(PRESETS.length, 9);
});

test('vòng tuần hoàn của nước: diorama, mưa, chú thích', () => {
  const p = planFromText('Vòng tuần hoàn của nước');
  assert.equal(p.style, 'diorama');
  assert.equal(p.sky, 'rain');
  assert.deepEqual(p.captions, ['Bốc hơi', 'Ngưng tụ', 'Mưa']);
});

test('cuộc sống không tự thêm dòng sông', () => {
  assert.ok(!planFromText('Vẻ đẹp trong cuộc sống').items.some((i) => i.type === 'river'));
});

test('không khớp preset: trích vật thể, không thì custom', () => {
  const a = planFromText('con mèo và ngôi nhà');
  assert.ok(a.items.some((i) => i.type === 'animal' && i.variant === 'cat'));
  assert.ok(a.items.some((i) => i.type === 'house'));
  const b = planFromText('cái diều bay');
  assert.ok(b.items.some((i) => i.type === 'custom'));
});

test('xe buýt không bị khớp thêm xe ô tô', () => {
  const p = planFromText('xe buýt trên đường');
  assert.ok(p.items.some((i) => i.type === 'bus'));
  assert.ok(!p.items.some((i) => i.type === 'car'));
});

test('input rỗng/quá dài vẫn trả plan hợp lệ', () => {
  assert.ok(planFromText('').items.length > 0);
  assert.ok(planFromText('a'.repeat(1000)).title.length <= 60);
});

test('sanitizePlan lọc type lạ -> custom, bỏ sign, giới hạn', () => {
  const p = sanitizePlan({
    title: 'Thử <b>nghiệm</b>',
    style: 'xxx',
    ground: 'lava',
    items: [
      { type: 'dinosaur', label: 'Khủng long' },
      { type: 'sign' },
      { type: 'tree', count: 99, color: 'red' },
      { type: 'animal', variant: 'dragon' },
      { type: 'person', variant: 'child', color: '#aabbcc' },
    ],
  });
  assert.equal(p.style, 'board');
  assert.equal(p.ground, 'grass');
  assert.ok(!p.title.includes('<'));
  assert.equal(p.items[0].type, 'custom');
  assert.equal(p.items[0].label, 'Khủng long');
  assert.ok(!p.items.some((i) => i.type === 'sign'));
  assert.equal(p.items[1].count, 4);
  assert.equal(p.items[1].color, undefined);
  assert.equal(p.items[2].variant, 'cat');
  assert.equal(p.items[3].color, '#aabbcc');
  assert.equal(sanitizePlan({ items: [] }), null);
  assert.equal(sanitizePlan(null), null);
  assert.equal(sanitizePlan({ items: 'x' }), null);
});
