// Prompt, kiểm tra/sửa JSON bài học, chia chunk nguyên văn. Thuần hàm → dễ test.
export const MAX_TEXT = 4000;
export const SUBJECTS = ['Khoa học', 'Lịch sử', 'Địa lí', 'Tiếng Việt', 'Đạo đức', 'Khác'];

export const normalizeText = (t) =>
  String(t ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** Khoá so sánh: chữ thường, bỏ mọi thứ không phải chữ/số. */
export const flat = (t) => normalizeText(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Tách câu theo . ! ? ; và xuống dòng (giữ dấu câu). */
export function splitSentences(text) {
  const out = [];
  for (const line of normalizeText(text).split('\n')) {
    const parts = line.match(/[^.!?;…]+(?:[.!?;…]+["'”’)\]]*|$)/gu) || [];
    for (const p of parts) {
      const s = p.trim();
      if (s && /[\p{L}\p{N}]/u.test(s)) out.push(s);
    }
  }
  return out;
}

/** Chia nguyên văn thành chunk ≤ perChunk câu. */
export function chunkText(text, perChunk = 2) {
  const sents = splitSentences(text);
  const chunks = [];
  for (let i = 0; i < sents.length; i += perChunk) chunks.push(sents.slice(i, i + perChunk).join(' '));
  return chunks;
}

const str = (v, max = 300) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const firstEmoji = (v, d) => {
  const s = str(v, 16);
  const m = s.match(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/u);
  return m ? m[0] : d;
};

function sanitizeNode(n, depth) {
  if (!n || typeof n !== 'object') return null;
  const text = str(n.text ?? n.title, 80);
  if (!text) return null;
  const node = { text };
  const e = firstEmoji(n.emoji, '');
  if (e) node.emoji = e;
  if (depth < 3) {
    const kids = arr(n.children).map((c) => sanitizeNode(c, depth + 1)).filter(Boolean).slice(0, 6);
    if (kids.length) node.children = kids;
  }
  return node;
}

const STOP = new Set('và của là có các những một trong được cho với này đó khi để từ như thì mà ở các cũng đã sẽ rất nên bị tại vì'.split(' '));

/** Tạo câu điền khuyết bằng code từ chunk gốc: ẩn một từ dài/ít phổ biến. */
export function clozeFromChunks(chunks, n = 6) {
  const out = [];
  for (const c of chunks) {
    for (const s of splitSentences(c)) {
      const words = s.split(/\s+/);
      let best = -1;
      let bestLen = 0;
      words.forEach((w, i) => {
        const core = w.replace(/[^\p{L}\p{N}]/gu, '');
        if (core.length >= 3 && !STOP.has(core.toLowerCase()) && core.length > bestLen && i > 0) {
          best = i;
          bestLen = core.length;
        }
      });
      if (best < 0) continue;
      const core = words[best].replace(/[^\p{L}\p{N}]/gu, '');
      words[best] = words[best].replace(core, '___');
      out.push({ sentence: words.join(' '), answer: core });
      if (out.length >= n) return out;
    }
  }
  return out;
}

/** Kiểm + sửa JSON do model trả. Trả lesson hợp lệ hoặc null nếu hỏng quá nặng. */
export function sanitizeLesson(raw, sourceText) {
  if (!raw || typeof raw !== 'object') return null;
  const text = normalizeText(sourceText);

  // chunks: phải ghép lại ≈ văn bản gốc, nếu không → tự chia bằng code
  let chunks = arr(raw.chunks).map((c) => str(c, 600)).filter(Boolean);
  if (!chunks.length || flat(chunks.join(' ')) !== flat(text)) chunks = chunkText(text);
  if (!chunks.length) return null;

  const keyIdeas = arr(raw.keyIdeas)
    .map((k) => ({
      emoji: firstEmoji(k?.emoji, '⭐'),
      title: str(k?.title, 60),
      detail: str(k?.detail, 160),
      keywords: arr(k?.keywords).map((w) => str(w, 30)).filter(Boolean).slice(0, 4),
    }))
    .filter((k) => k.title)
    .slice(0, 6);
  const title = str(raw.title, 80);
  if (!title || keyIdeas.length < 1) return null;

  const subject = SUBJECTS.includes(raw.subject) ? raw.subject : 'Khác';
  const summary = str(raw.summary, 240) || splitSentences(text)[0] || '';

  let mindmap = null;
  const mr = raw.mindmap && typeof raw.mindmap === 'object' ? raw.mindmap : null;
  if (mr) {
    const kids = arr(mr.children).map((c) => sanitizeNode(c, 2)).filter(Boolean).slice(0, 6);
    const root = str(mr.root, 80) || title;
    if (kids.length) mindmap = { root, children: kids };
  }
  if (!mindmap) mindmap = { root: title, children: keyIdeas.map((k) => ({ text: k.title, emoji: k.emoji, children: k.keywords.slice(0, 3).map((w) => ({ text: w })) })) };

  const flashcards = arr(raw.flashcards)
    .map((f) => ({ q: str(f?.q, 200), a: str(f?.a, 240) }))
    .filter((f) => f.q && f.a)
    .slice(0, 10);

  const quiz = arr(raw.quiz)
    .map((q) => {
      const choices = arr(q?.choices).map((c) => str(c, 120)).filter(Boolean).slice(0, 4);
      const answer = Number.isInteger(q?.answer) ? q.answer : Number.parseInt(q?.answer, 10);
      return { q: str(q?.q, 240), choices, answer, explain: str(q?.explain, 240) };
    })
    .filter((q) => q.q && q.choices.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length)
    .slice(0, 8);

  let cloze = arr(raw.cloze)
    .map((c) => ({ sentence: str(c?.sentence, 300), answer: str(c?.answer, 40) }))
    .filter((c) => c.answer && c.sentence.includes('___'))
    .slice(0, 8);
  if (cloze.length < 4) {
    const extra = clozeFromChunks(chunks, 6).filter((e) => !cloze.some((c) => c.answer === e.answer));
    cloze = [...cloze, ...extra].slice(0, 8);
  }

  let mnemonic = null;
  if (raw.mnemonic && typeof raw.mnemonic === 'object') {
    const t = str(raw.mnemonic.text, 400);
    if (t) mnemonic = { type: ['acrostic', 'rhyme', 'story'].includes(raw.mnemonic.type) ? raw.mnemonic.type : 'rhyme', text: t, explain: str(raw.mnemonic.explain, 300) };
  }
  const selfCheck = arr(raw.selfCheck).map((s) => str(s, 200)).filter(Boolean).slice(0, 3);
  if (!selfCheck.length) selfCheck.push(`Tại sao bài "${title}" quan trọng? Con thử giải thích bằng lời của con nhé.`);

  return {
    title, subject, emoji: firstEmoji(raw.emoji, '📖'), summary,
    keyIdeas, mindmap, chunks, flashcards, quiz, cloze, mnemonic, selfCheck,
  };
}

/** Lấy object JSON từ phản hồi Workers AI (object, chuỗi, hoặc dạng OpenAI). */
export function extractJson(res) {
  let v = res;
  if (v && typeof v === 'object') {
    if (v.choices?.[0]?.message?.content !== undefined) v = v.choices[0].message.content;
    else if (v.response !== undefined) v = v.response;
    else if (v.result?.response !== undefined) v = v.result.response;
  }
  if (v && typeof v === 'object') return v;
  if (typeof v !== 'string') return null;
  let s = v.replace(/```(?:json)?/gi, '').trim();
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  s = s.slice(a, b + 1);
  try {
    return JSON.parse(s);
  } catch {
    try {
      return JSON.parse(s.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return null;
    }
  }
}

const node = { type: 'object', properties: { text: { type: 'string' }, emoji: { type: 'string' }, children: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } } }, required: ['text'] };
export const LESSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' }, subject: { type: 'string', enum: SUBJECTS }, emoji: { type: 'string' }, summary: { type: 'string' },
    keyIdeas: { type: 'array', items: { type: 'object', properties: { emoji: { type: 'string' }, title: { type: 'string' }, detail: { type: 'string' }, keywords: { type: 'array', items: { type: 'string' } } }, required: ['title', 'detail'] } },
    mindmap: { type: 'object', properties: { root: { type: 'string' }, children: { type: 'array', items: node } }, required: ['root', 'children'] },
    chunks: { type: 'array', items: { type: 'string' } },
    flashcards: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, a: { type: 'string' } }, required: ['q', 'a'] } },
    quiz: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, choices: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' }, explain: { type: 'string' } }, required: ['q', 'choices', 'answer'] } },
    cloze: { type: 'array', items: { type: 'object', properties: { sentence: { type: 'string' }, answer: { type: 'string' } }, required: ['sentence', 'answer'] } },
    mnemonic: { type: 'object', properties: { type: { type: 'string', enum: ['acrostic', 'rhyme', 'story'] }, text: { type: 'string' }, explain: { type: 'string' } }, required: ['type', 'text'] },
    selfCheck: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'subject', 'summary', 'keyIdeas', 'mindmap', 'chunks', 'flashcards', 'quiz', 'cloze', 'selfCheck'],
};

export function buildMessages(text) {
  const system = `Bạn là cô giáo tiểu học Việt Nam, giúp học sinh lớp 4 (9–10 tuổi) học thuộc bài. Biến bài học thành bộ học nhớ.
QUY TẮC:
- CHỈ dùng thông tin có trong bài, KHÔNG bịa thêm. Ngôn ngữ đơn giản, thân thiện với bé 9–10 tuổi.
- Chỉ trả về MỘT đối tượng JSON hợp lệ, không giải thích bên ngoài.
- "chunks": chia NGUYÊN VĂN bài thành các đoạn nhỏ (mỗi đoạn tối đa 2 câu), giữ đúng từng chữ, không viết lại, không bỏ sót.
- "keyIdeas": 3–6 ý chính (title ≤ 6 từ, detail ≤ 20 từ, keywords 1–3 từ khoá có trong bài, emoji hợp ý).
- "mindmap": {root, children:[{text, emoji, children:[{text}]}]} tối đa 3 tầng, chữ ngắn.
- "flashcards": 5–10 thẻ {q,a}. "quiz": 4–8 câu trắc nghiệm 3 lựa chọn, "answer" là chỉ số (0,1,2) đáp án đúng, "explain" ngắn.
- "cloze": 4–8 câu LẤY NGUYÊN VĂN từ bài, thay một từ quan trọng bằng ___, "answer" là từ bị ẩn.
- "mnemonic": {type: acrostic|rhyme|story, text, explain} mẹo nhớ chỉ dựa trên nội dung bài.
- "selfCheck": 2–3 câu hỏi "Tại sao…?"/"Làm thế nào…?" để bé tự giải thích.
- "subject" là một trong: ${SUBJECTS.join(', ')}.`;
  const user = `Bài học:\n"""\n${text}\n"""\nTrả về JSON với các khoá: title, subject, emoji, summary, keyIdeas, mindmap, chunks, flashcards, quiz, cloze, mnemonic, selfCheck.`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** Gọi 1 model, trả lesson đã sanitize. useSchema: ép json_schema. */
export async function runModel(env, model, text, { useSchema = true, timeoutMs = 25000 } = {}) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), timeoutMs); });
  const params = { messages: buildMessages(text), max_tokens: 4096, temperature: 0.3 };
  if (useSchema) params.response_format = { type: 'json_schema', json_schema: LESSON_SCHEMA };
  try {
    const res = await Promise.race([env.AI.run(model, params), timeout]);
    const lesson = sanitizeLesson(extractJson(res), text);
    if (!lesson) throw new Error('invalid_lesson');
    return lesson;
  } finally {
    clearTimeout(timer);
  }
}

export const isQuotaError = (e) => /\b4006\b|daily free allocation|neurons/i.test(String(e?.message || e));

/** Model chính → (lỗi/JSON hỏng) → model dự phòng một lần. Lỗi 4006 ném lên ngay. */
export async function generateLesson(env, text, opts = {}) {
  try {
    return await runModel(env, env.AI_MODEL, text, { useSchema: true, ...opts });
  } catch (e) {
    if (isQuotaError(e)) throw e;
    if (!env.AI_MODEL_FALLBACK) throw e;
    return await runModel(env, env.AI_MODEL_FALLBACK, text, { useSchema: false, ...opts });
  }
}
