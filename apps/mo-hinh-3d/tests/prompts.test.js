import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLE, MODEL, slug, stripAccents, labelToEnglish, stickerPrompt, previewPrompt, stickerKey, previewKey, normalizePlan } from '../src/prompts.js';

test('model là flux-2-klein-4b', () => assert.equal(MODEL, '@cf/black-forest-labs/flux-2-klein-4b'));

test('slug bỏ dấu, ký tự lạ', () => {
  assert.equal(slug('Mẹ'), 'me');
  assert.equal(slug('Đám mây  to!'), 'dam-may-to');
  assert.equal(slug(''), 'x');
  assert.equal(stripAccents('Vẻ đẹp'), 've dep');
});

test('từ điển + fallback dùng chính label', () => {
  assert.equal(labelToEnglish('Mẹ'), 'mother');
  assert.equal(labelToEnglish('Con mèo'), 'cat');
  assert.equal(labelToEnglish('Hoa sen'), 'Hoa sen');
});

test('sticker prompt: có STYLE, người Việt, mẹ trẻ, bé vui', () => {
  const mom = stickerPrompt('person', 'Mẹ', 'adult');
  assert.ok(mom.endsWith(STYLE));
  assert.match(mom, /young Vietnamese mother/);
  assert.match(mom, /black hair/);
  assert.doesNotMatch(mom, /\b(old|elderly|grandmother)\b/);
  const kid = stickerPrompt('person', 'Bé', 'child');
  assert.match(kid, /happy Vietnamese/);
  assert.match(stickerPrompt('animal', 'Mèo', 'cat'), /cat/);
  assert.match(stickerPrompt('tree', '', ''), /tree/);
  assert.match(stickerPrompt('custom', 'Con rùa', ''), /turtle/);
});

test('STYLE đúng spec', () => {
  assert.match(STYLE, /isolated on pure white background, no text, no border, no shadow$/);
  assert.match(STYLE, /chibi proportions/);
});

const plan = { ground: 'grass', sky: 'day', title: 'x', items: [{ type: 'house' }, { type: 'tree', count: 2 }, { type: 'person', label: 'Mẹ', variant: 'adult' }] };

test('preview prompt: diorama bàn học, không chữ, liệt kê vật', () => {
  const p = previewPrompt(plan, 'easy');
  assert.match(p, /^photo of a cute children's paper craft 3D diorama on a classroom wooden desk, made by a 4th grader/);
  assert.match(p, /2 x /);
  assert.match(p, /mother/);
  assert.match(p, /no text/);
  assert.notEqual(p, previewPrompt(plan, 'hard'));
});

test('khoá cache ổn định', async () => {
  assert.equal(stickerKey('person', 'Mẹ', 'adult'), 'stk:v1:person:me:adult');
  assert.equal(stickerKey('tree', '', ''), 'stk:v1:tree:x:default');
  const a = await previewKey(plan, 'easy');
  const b = await previewKey({ ...plan, title: 'Khác' }, 'easy');
  assert.equal(a, b, 'title không ảnh hưởng');
  assert.match(a, /^pre:v1:[0-9a-f]{40}:easy$/);
  assert.notEqual(a, await previewKey(plan, 'hard'));
  assert.equal(normalizePlan(plan).items[1].count, 2);
});
