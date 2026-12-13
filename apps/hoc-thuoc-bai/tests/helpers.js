export const SAMPLE = `Nước ở sông, hồ, biển bị Mặt Trời đun nóng và bay hơi lên cao. Hơi nước gặp lạnh ngưng tụ thành những giọt nước nhỏ li ti tạo thành mây.
Các giọt nước trong mây to dần rồi rơi xuống đất thành mưa. Nước mưa chảy ra sông, hồ, biển và thấm vào lòng đất. Cứ như thế, nước luôn tuần hoàn trong tự nhiên.`;

export class MemKV {
  constructor() { this.m = new Map(); }
  async get(k, type) { const v = this.m.get(k); if (v === undefined) return null; return type === 'json' ? JSON.parse(v) : v; }
  async put(k, v) { this.m.set(k, String(v)); }
}

export const goodRaw = (text = SAMPLE) => ({
  title: 'Vòng tuần hoàn của nước', subject: 'Khoa học', emoji: '💧', summary: 'Nước bay hơi, thành mây rồi rơi xuống thành mưa.',
  keyIdeas: [{ emoji: '☀️', title: 'Nước bay hơi', detail: 'Mặt Trời đun nóng nước nên bay hơi', keywords: ['bay hơi'] }],
  mindmap: { root: 'Vòng tuần hoàn', children: [{ text: 'Bay hơi', emoji: '☀️', children: [{ text: 'Mặt Trời' }] }] },
  chunks: [text],
  flashcards: [{ q: 'Nước bay hơi nhờ gì?', a: 'Mặt Trời' }],
  quiz: [{ q: 'Mây tạo thành từ?', choices: ['Giọt nước nhỏ', 'Khói', 'Đá'], answer: 0, explain: 'Hơi nước ngưng tụ' }],
  cloze: [{ sentence: 'Nước luôn ___ trong tự nhiên.', answer: 'tuần hoàn' }],
  mnemonic: { type: 'rhyme', text: 'Bay – Mây – Mưa', explain: 'ba bước' }, selfCheck: ['Tại sao có mưa?'],
});

export const fakeAI = (impl) => ({ calls: [], async run(model, params) { this.calls.push({ model, params }); return impl(model, params, this.calls.length); } });
export const baseEnv = (over = {}) => ({ AI_MODEL: 'main', AI_MODEL_FALLBACK: 'fb', VISION_MODEL: 'vis', DAILY_CAP: '3', ...over });
export const req = (body, headers = {}) => new Request('https://x.test/api/lesson', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
