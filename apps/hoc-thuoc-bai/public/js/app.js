import { esc, $, toast } from './util.js';
import { createLesson, aiOcr, getUsage } from './api.js';
import { fileToCanvas, tesseractRead, canvasToJpegDataUrl } from './ocr.js';
import { loadAll, addLesson, getLesson, recordReview, removeLesson, exportJson, importJson } from './store.js';
import { dueItems, daysUntilDue, isDue } from './leitner.js';
import { step1, step2, step3, step4, step5 } from './steps.js';

const app = $('#app');
const STEPS = [
  ['① Hiểu bài', '🖼', step1], ['② Sơ đồ', '🧠', step2], ['③ Học thuộc', '🔤', step3], ['④ Tự kiểm tra', '⭐', step4], ['⑤ Mẹo nhớ', '💡', step5],
];

async function showUsage() {
  const u = await getUsage();
  const chip = $('#usage');
  if (u && u.cap) { chip.textContent = `🤖 Hôm nay: ${u.used}/${u.cap} bài mới`; chip.hidden = false; }
}

/* ---------------- Trang nhập ---------------- */
let draft = { text: '', tab: 'paste', canvases: [] };

function home() {
  const items = loadAll();
  const due = dueItems(items);
  app.innerHTML = `
    ${due.length ? `<a class="due-badge" href="#/review">🔔 Hôm nay cần ôn: ${due.length} bài</a>` : ''}
    <section class="panel">
      <h1>Con cần học bài gì? ✨</h1>
      <div class="tabs"><button data-t="photo" class="${draft.tab === 'photo' ? 'on' : ''}">📷 Chụp/Tải ảnh</button><button data-t="paste" class="${draft.tab === 'paste' ? 'on' : ''}">📝 Dán chữ</button></div>
      <div id="photo" ${draft.tab === 'photo' ? '' : 'hidden'}>
        <label class="btn pick">📷 Chọn ảnh trang vở/sách<input id="file" type="file" accept="image/*" multiple hidden></label>
        <p class="muted small" id="ocrmsg">Có thể chọn nhiều ảnh. Ảnh chỉ được đọc ngay trên máy, không lưu lại.</p>
        <button class="btn ghost" id="ai" hidden>🤖 Đọc bằng AI (chữ viết tay/ảnh mờ)</button>
      </div>
      <label for="txt" class="small muted">Văn bản (con hoặc bố mẹ có thể sửa lại cho đúng):</label>
      <textarea id="txt" rows="8" maxlength="4000" placeholder="Dán hoặc gõ bài cần học thuộc vào đây…">${esc(draft.text)}</textarea>
      <div class="small muted"><span id="cnt">0</span>/4000 chữ</div>
      <button class="btn go big" id="make">✨ Tạo bài học</button>
      <p id="err" class="err" hidden></p>
    </section>
    <section class="panel">
      <h2>📚 Bài của con</h2>
      ${items.length ? `<ul class="lessons">${items.map((it) => `
        <li><a href="#/lesson/${esc(it.id)}"><span class="le">${esc(it.emoji || '📖')}</span><span><b>${esc(it.title)}</b><br><small>${esc(it.subject || '')} · hộp ${Number(it.box) || 1}/5 · ${isDue(it) ? '<em class="due">đến hạn ôn</em>' : `ôn sau ${daysUntilDue(it)} ngày`}</small></span></a>
        <button class="x" data-del="${esc(it.id)}" aria-label="Xoá bài">🗑</button></li>`).join('')}</ul>` : '<p class="muted">Chưa có bài nào. Tạo bài đầu tiên nhé!</p>'}
      <div class="row"><button class="btn ghost" id="exp">📤 Xuất</button><label class="btn ghost">📥 Nhập<input id="imp" type="file" accept="application/json,.json" hidden></label></div>
    </section>
    <details class="panel parent"><summary>👨‍👩‍👧 Góc phụ huynh</summary>
      <ul>
        <li><b>Tự trả lời (retrieval practice):</b> cố nhớ lại mà không nhìn bài giúp nhớ lâu hơn đọc đi đọc lại.</li>
        <li><b>Ôn cách quãng:</b> ôn lại sau 1, 3, 7, 14, 30 ngày – đúng lúc sắp quên thì nhớ chắc nhất.</li>
        <li><b>Hình + chữ (dual coding):</b> infographic và sơ đồ tư duy giúp não lưu bài bằng hai đường.</li>
        <li><b>Chia nhỏ (chunking):</b> học từng đoạn ngắn rồi mới ghép lại.</li>
        <li><b>Tự giải thích:</b> con nói lại bằng lời của mình để hiểu sâu hơn.</li>
        <li>Mẹo: mỗi lần học 10–15 phút, ôn lại trước khi đi ngủ. Ảnh không được lưu trên máy chủ.</li>
      </ul>
    </details>`;
  const txt = $('#txt');
  const cnt = $('#cnt');
  const upd = () => { draft.text = txt.value; cnt.textContent = txt.value.length; };
  txt.oninput = upd; upd();
  app.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { draft.tab = b.dataset.t; home(); }; });
  app.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { if (confirm('Xoá bài này?')) { removeLesson(b.dataset.del); home(); } }; });
  $('#exp').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
    a.download = 'hoc-thuoc-bai.json'; a.click();
  };
  $('#imp').onchange = async (e) => {
    try { const n = importJson(await e.target.files[0].text()); toast(`Đã nhập ${n} bài`); home(); } catch { toast('File không đúng định dạng'); }
  };
  $('#file').onchange = onFiles;
  if (draft.canvases.length) $('#ai').hidden = false;
  $('#ai').onclick = onAiOcr;
  $('#make').onclick = onMake;
}

async function onFiles(e) {
  const files = [...e.target.files];
  if (!files.length) return;
  const msg = $('#ocrmsg');
  draft.canvases = [];
  let all = [];
  let tessFailed = false;
  for (let i = 0; i < files.length; i++) {
    try {
      msg.textContent = `Đang mở ảnh ${i + 1}/${files.length}…`;
      const c = await fileToCanvas(files[i]);
      draft.canvases.push(c);
      if (tessFailed) continue;
      try {
        all.push(await tesseractRead(c, (p) => { msg.textContent = `Đang đọc ảnh ${i + 1}/${files.length}: ${Math.round(p * 100)}%`; }));
      } catch { tessFailed = true; }
    } catch { toast('Không mở được một ảnh'); }
  }
  $('#ai').hidden = !draft.canvases.length;
  if (tessFailed) {
    msg.textContent = 'Không tải được bộ đọc ảnh trên máy (có thể mất mạng). Con bấm "🤖 Đọc bằng AI" hoặc dán chữ nhé.';
  } else {
    msg.textContent = 'Đã đọc xong! Con kiểm tra và sửa chữ sai ở ô bên dưới nhé.';
    draft.text = [draft.text.trim(), ...all].filter(Boolean).join('\n');
    $('#txt').value = draft.text; $('#txt').dispatchEvent(new Event('input'));
  }
}

async function onAiOcr() {
  const msg = $('#ocrmsg'), btn = $('#ai');
  btn.disabled = true;
  try {
    const parts = [];
    for (let i = 0; i < draft.canvases.length; i++) {
      msg.textContent = `🤖 AI đang đọc ảnh ${i + 1}/${draft.canvases.length}…`;
      parts.push((await aiOcr(canvasToJpegDataUrl(draft.canvases[i]))).text);
    }
    draft.text = parts.filter(Boolean).join('\n');
    $('#txt').value = draft.text; $('#txt').dispatchEvent(new Event('input'));
    msg.textContent = 'AI đã đọc xong. Con kiểm tra lại chữ nhé!';
  } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
}

async function onMake() {
  const err = $('#err'), btn = $('#make');
  const text = $('#txt').value.trim();
  err.hidden = true;
  if (text.length < 20) { err.textContent = 'Bài hơi ngắn, con nhập thêm nhé.'; err.hidden = false; return; }
  btn.disabled = true; btn.textContent = '⏳ Cô AI đang soạn bài… (khoảng 20 giây)';
  try {
    const { lesson } = await createLesson(text);
    const item = addLesson(lesson);
    draft = { text: '', tab: 'paste', canvases: [] };
    location.hash = `#/lesson/${item.id}`;
  } catch (e) {
    err.textContent = e.message || 'Có lỗi, con thử lại nhé'; err.hidden = false;
    btn.disabled = false; btn.textContent = '✨ Tạo bài học';
  }
}

/* ---------------- Trang bài học ---------------- */
function lessonPage(id, { review = false, step = 1 } = {}) {
  const item = getLesson(id);
  if (!item) { location.hash = '#/'; return; }
  const seq = review ? [4, 3] : [1, 2, 3, 4, 5];
  let cur = Math.min(Math.max(step, 1), 5);
  if (review) cur = 4;
  const scores = {};
  app.innerHTML = `
    <div class="lesson-top"><a href="#/" class="back">⬅ Trang chủ</a><h2>${esc(item.emoji || '')} ${esc(item.title)}</h2>${review ? '<span class="chip">🔁 Buổi ôn</span>' : ''}</div>
    <nav class="steps" id="steps">${STEPS.map((s, i) => `<button data-s="${i + 1}" ${review && !seq.includes(i + 1) ? 'disabled' : ''}><span>${s[1]}</span><small>${s[0]}</small></button>`).join('')}</nav>
    <section id="stage" class="stage"></section>
    <div class="row nav"><button class="btn ghost" id="prev">⬅ Bước trước</button><button class="btn go" id="nextstep">Bước tiếp ➜</button></div>`;
  const stage = $('#stage');
  function go(n) {
    cur = n;
    app.querySelectorAll('#steps button').forEach((b) => b.classList.toggle('on', +b.dataset.s === cur));
    $('#prev').disabled = seq.indexOf(cur) <= 0;
    const last = seq.indexOf(cur) >= seq.length - 1;
    $('#nextstep').textContent = last ? (review ? '✅ Xong buổi ôn' : '🏁 Xong bài') : 'Bước tiếp ➜';
    stage.innerHTML = '';
    const fn = STEPS[cur - 1][2];
    fn(stage, { lesson: item.lesson, review, onDone: (sc) => { scores[cur] = sc; } });
    window.scrollTo({ top: 0 });
    history.replaceState(null, '', `#/${review ? 'review' : 'lesson'}/${id}/${cur}`);
  }
  app.querySelectorAll('#steps button').forEach((b) => { b.onclick = () => go(+b.dataset.s); });
  $('#prev').onclick = () => go(seq[seq.indexOf(cur) - 1]);
  $('#nextstep').onclick = () => {
    const i = seq.indexOf(cur);
    if (i < seq.length - 1) return go(seq[i + 1]);
    const vals = Object.values(scores);
    if (review || vals.length) recordReview(id, vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0.5);
    toast(review ? 'Đã ghi lại buổi ôn 🎉' : 'Hẹn con ôn lại vào ngày mai nhé 🌙');
    location.hash = '#/';
  };
  go(cur);
}

function reviewList() {
  const due = dueItems(loadAll());
  if (!due.length) { location.hash = '#/'; return; }
  app.innerHTML = `<div class="lesson-top"><a href="#/" class="back">⬅ Trang chủ</a><h2>🔔 Hôm nay cần ôn</h2></div>
    <ul class="lessons panel">${due.map((it) => `<li><a href="#/review/${esc(it.id)}"><span class="le">${esc(it.emoji || '📖')}</span><span><b>${esc(it.title)}</b><br><small>hộp ${Number(it.box) || 1}/5</small></span></a></li>`).join('')}</ul>`;
}

function route() {
  const [, a, id, st] = location.hash.split('/');
  if (a === 'lesson' && id) lessonPage(id, { step: +st || 1 });
  else if (a === 'review' && id) lessonPage(id, { review: true });
  else if (a === 'review') reviewList();
  else home();
  if (!a) showUsage();
}
window.addEventListener('hashchange', route);
route();
