import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeLesson, chunkText, splitSentences, flat, extractJson, generateLesson, clozeFromChunks } from '../src/lesson.js';
import { SAMPLE, goodRaw, fakeAI, baseEnv } from './helpers.js';

test('splitSentences tách theo . ! ? ; và xuống dòng', () => {
  assert.deepEqual(splitSentences('A b. C d! E f?\nG h; I'), ['A b.', 'C d!', 'E f?', 'G h;', 'I']);
});

test('chunkText: ≤ 2 câu/chunk và ghép lại đúng nguyên văn', () => {
  const ch = chunkText(SAMPLE);
  assert.equal(ch.length, 3);
  assert.equal(flat(ch.join(' ')), flat(SAMPLE));
  for (const c of ch) assert.ok(splitSentences(c).length <= 2);
});

test('sanitizeLesson giữ chunks khi khớp văn bản gốc', () => {
  const raw = goodRaw();
  raw.chunks = chunkText(SAMPLE);
  const l = sanitizeLesson(raw, SAMPLE);
  assert.deepEqual(l.chunks, raw.chunks);
});

test('sanitizeLesson tự chia lại chunks khi model viết lại bài', () => {
  const raw = goodRaw();
  raw.chunks = ['Nước đi lên trời rồi rơi xuống.'];
  const l = sanitizeLesson(raw, SAMPLE);
  assert.equal(flat(l.chunks.join(' ')), flat(SAMPLE));
  assert.ok(l.chunks.length > 1);
});

test('sanitizeLesson sửa thiếu sót: subject, quiz sai, cloze, mindmap', () => {
  const raw = goodRaw();
  raw.subject = 'Toán';
  raw.quiz = [{ q: 'x', choices: ['a', 'b'], answer: 5 }, { q: 'y', choices: ['a', 'b', 'c'], answer: '2' }];
  raw.cloze = [{ sentence: 'không có chỗ trống', answer: 'x' }];
  delete raw.mindmap; delete raw.selfCheck; delete raw.summary;
  const l = sanitizeLesson(raw, SAMPLE);
  assert.equal(l.subject, 'Khác');
  assert.equal(l.quiz.length, 1);
  assert.equal(l.quiz[0].answer, 2);
  assert.ok(l.cloze.length >= 4 && l.cloze.every((c) => c.sentence.includes('___')));
  assert.equal(l.mindmap.root, raw.title);
  assert.ok(l.mindmap.children.length >= 1);
  assert.ok(l.selfCheck.length >= 1);
  assert.ok(l.summary.length > 0);
});

test('sanitizeLesson từ chối khi thiếu title/keyIdeas hoặc không phải object', () => {
  assert.equal(sanitizeLesson(null, SAMPLE), null);
  assert.equal(sanitizeLesson({ title: 'x', keyIdeas: [] }, SAMPLE), null);
});

test('clozeFromChunks ẩn đúng một từ và đáp án nằm trong câu gốc', () => {
  for (const c of clozeFromChunks(chunkText(SAMPLE), 5)) {
    assert.equal(c.sentence.split('___').length, 2);
    assert.ok(SAMPLE.includes(c.answer));
  }
});

test('extractJson: code fence, rác xung quanh, dấu phẩy thừa, dạng OpenAI', () => {
  assert.deepEqual(extractJson('```json\n{"a":1,}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Đây: {"a":{"b":2}} xong'), { a: { b: 2 } });
  assert.deepEqual(extractJson({ response: { a: 1 } }), { a: 1 });
  assert.deepEqual(extractJson({ choices: [{ message: { content: '{"a":3}' } }] }), { a: 3 });
  assert.equal(extractJson('không có json'), null);
});

test('generateLesson: model chính hỏng JSON → thử fallback đúng một lần', async () => {
  const ai = fakeAI((model) => (model === 'main' ? { response: 'xin lỗi' } : { response: JSON.stringify(goodRaw()) }));
  const l = await generateLesson({ ...baseEnv(), AI: ai }, SAMPLE);
  assert.equal(l.title, 'Vòng tuần hoàn của nước');
  assert.deepEqual(ai.calls.map((c) => c.model), ['main', 'fb']);
  assert.ok(ai.calls[0].params.response_format);
  assert.ok(!ai.calls[1].params.response_format);
});

test('generateLesson: cả hai lỗi → ném lỗi; lỗi 4006 không thử fallback', async () => {
  const bad = fakeAI(() => ({ response: 'x' }));
  await assert.rejects(generateLesson({ ...baseEnv(), AI: bad }, SAMPLE));
  assert.equal(bad.calls.length, 2);
  const q = fakeAI(() => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); });
  await assert.rejects(generateLesson({ ...baseEnv(), AI: q }, SAMPLE), /4006/);
  assert.equal(q.calls.length, 1);
});
