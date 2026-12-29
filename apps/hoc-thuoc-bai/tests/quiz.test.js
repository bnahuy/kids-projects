import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuiz, splitSentences, candidates, numberVariants } from '../public/js/quiz.js';
import { coverOrder, coveredSet, coverSteps, tokenize } from '../public/js/mask.js';
import { markAnswer } from '../public/js/steps.js';

const LESSON = {
  chunks: [
    'Sông Hồng dài khoảng 1.149 km, chảy qua Hà Nội.',
    'Sông Hồng bồi đắp nên đồng bằng Bắc Bộ màu mỡ.',
    'Năm 1945, nước ta giành được độc lập. Hồ Chí Minh đọc Tuyên ngôn Độc lập tại Quảng trường Ba Đình.',
    'Nước ở sông hồ biển bị Mặt Trời đun nóng và bay hơi lên cao.',
    'Hơi nước gặp lạnh ngưng tụ thành mây, rồi mưa rơi xuống đất.',
  ],
  keyIdeas: [{ keywords: ['bay hơi', 'ngưng tụ', 'đồng bằng'] }],
};

test('tách câu không cắt đôi số như 1.149', () => {
  assert.deepEqual(splitSentences('Sông dài khoảng 1.149 km nhé. Năm 1945 nước ta độc lập!'), ['Sông dài khoảng 1.149 km nhé.', 'Năm 1945 nước ta độc lập!']);
});

test('cụm có thể che: số, tên riêng, từ khoá', () => {
  const c = candidates('Sông Hồng dài khoảng 1.149 km, chảy qua Hà Nội.', []);
  const by = Object.fromEntries(c.map((x) => [x.text, x.kind]));
  assert.equal(by['1.149'], 'num');
  assert.equal(by['Sông Hồng'], 'name');
  assert.equal(by['Hà Nội'], 'name');
  assert.ok(!c.some((x) => x.text === 'Tuyên'));
  assert.equal(candidates('Nước bị Mặt Trời đun nóng và bay hơi lên cao.', ['bay hơi']).find((x) => x.text === 'bay hơi')?.kind, 'key');
});

test('câu đố: 5 câu, 4 đáp án khác nhau, đúng 1 đáp án nằm nguyên văn trong bài', () => {
  for (const seed of [1, 2, 3, 42, 99]) {
    const qs = buildQuiz(LESSON, { seed });
    assert.equal(qs.length, 5);
    assert.equal(new Set(qs.map((q) => q.q)).size, 5);
    for (const q of qs) {
      assert.ok(q.choices.length >= 3 && q.choices.length <= 4);
      assert.equal(new Set(q.choices.map((c) => c.toLowerCase())).size, q.choices.length, 'đáp án không trùng');
      assert.ok(q.q.includes('___'));
      const ans = q.choices[q.answer];
      assert.ok(LESSON.chunks.join(' ').toLowerCase().includes(q.q.replace('___', ans).toLowerCase()), 'điền đáp án ra đúng câu trong bài');
      assert.ok(q.source.toLowerCase().includes(ans.toLowerCase()), 'đoạn nguồn chứa đáp án');
      assert.ok(LESSON.chunks.includes(q.source));
    }
  }
});

test('câu đố: năm chỉ nhiễu bằng năm, số đo nhiễu bằng số cùng kiểu', () => {
  const qs = buildQuiz(LESSON, { seed: 5 });
  const year = qs.find((q) => q.choices[q.answer] === '1945');
  assert.ok(year.choices.every((c) => /^\d{4}$/.test(c)));
  assert.deepEqual(numberVariants('1.149').every((v) => /^\d{1,3}(\.\d{3})*$/.test(v)), true);
  assert.ok(!numberVariants('1.149').includes('1.149'));
});

test('câu đố: bài quá ngắn thì không tạo câu, không lỗi', () => {
  assert.deepEqual(buildQuiz({ chunks: ['Mưa.'], keyIdeas: [] }), []);
  assert.deepEqual(buildQuiz({ chunks: [] }), []);
});

test('tô đáp án trong đoạn bài và vẫn escape HTML', () => {
  assert.equal(markAnswer('Sông <Hồng> dài', '<Hồng>'), 'Sông <mark>&lt;Hồng&gt;</mark> dài');
  assert.equal(markAnswer('abc', 'xyz'), 'abc');
});

test('tự che dần: mỗi bước che thêm 20%, giữ chữ đã che, bước cuối che hết', () => {
  const txt = 'Nước ở sông hồ biển bị Mặt Trời đun nóng và bay hơi lên cao rất nhanh';
  const n = tokenize(txt).length;
  assert.equal(coverSteps(), 5);
  let prev = new Set();
  for (let s = 0; s <= 5; s++) {
    const cur = coveredSet(txt, s, 3);
    assert.equal(cur.size, Math.round(n * s * 0.2));
    prev.forEach((i) => assert.ok(cur.has(i), 'chữ đã che phải còn che'));
    prev = cur;
  }
  assert.equal(coveredSet(txt, 5, 3).size, n);
  assert.deepEqual(coverOrder(txt, 3), coverOrder(txt, 3));
  assert.notDeepEqual(coverOrder(txt, 3), coverOrder(txt, 4));
  assert.ok(![...coveredSet('— Mưa rơi —', 5)].includes(0), 'không che dấu câu đứng riêng');
});
