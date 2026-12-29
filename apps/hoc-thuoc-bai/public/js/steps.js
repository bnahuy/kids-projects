import { esc, $, shuffle, loadScript, toast, speak } from './util.js';
import { maskText, initialsLine, compareSpeech, sameAnswer, normWord, tokenize, coveredSet, coverSteps } from './mask.js';
import { buildQuiz } from './quiz.js';
import { layoutMindmap, mindmapSvg } from './mindmap.js';

const COLORS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

/* ---------- ① Infographic ---------- */
function boldKeywords(detail, kws) {
  let out = esc(detail);
  for (const k of kws) {
    if (!k) continue;
    const re = new RegExp(esc(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
    out = out.replace(re, (m) => `<b>${m}</b>`);
  }
  return out;
}

export function step1(el, { lesson }) {
  el.innerHTML = `
    <p class="why">💡 Hiểu bài trước rồi mới học thuộc: nhìn tranh và ý chính giúp não nhớ dễ hơn.</p>
    <div id="info" class="infographic">
      <div class="info-head"><span class="big-emoji">${esc(lesson.emoji)}</span><div><h2>${esc(lesson.title)}</h2><span class="tag">${esc(lesson.subject)}</span></div></div>
      <p class="summary">${esc(lesson.summary)}</p>
      <div class="ideas">${lesson.keyIdeas.map((k, i) => `
        <div class="idea ${COLORS[i % 6]}"><div class="idea-emoji">${esc(k.emoji)}</div><h3>${esc(k.title)}</h3><p>${boldKeywords(k.detail, k.keywords)}</p></div>`).join('')}
      </div>
    </div>
    <div class="row"><button class="btn ghost" id="print1">🖨 In</button><button class="btn ghost" id="save1">🖼 Lưu ảnh</button></div>`;
  $('#print1', el).onclick = () => printOnly('info');
  $('#save1', el).onclick = async () => {
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.min.js');
      const url = await window.htmlToImage.toPng($('#info', el), { pixelRatio: 2, backgroundColor: '#fff' });
      const a = document.createElement('a'); a.href = url; a.download = 'infographic.png'; a.click();
    } catch { toast('Chưa lưu ảnh được, con bấm 🖨 In rồi chọn "Lưu thành PDF" nhé'); }
  };
}

function printOnly(id) {
  document.body.dataset.print = id;
  const clear = () => { delete document.body.dataset.print; window.removeEventListener('afterprint', clear); };
  window.addEventListener('afterprint', clear);
  window.print();
}

/* ---------- ② Mindmap ---------- */
function mdFromMindmap(m) {
  // markmap hiển thị cả HTML trong markdown, nên escape chữ trước khi dựng sơ đồ.
  const line = (n, d) => `${'#'.repeat(Math.min(d, 6))} ${n.emoji ? esc(n.emoji) + ' ' : ''}${esc(n.text)}\n` + (n.children || []).map((c) => line(c, d + 1)).join('');
  return `# ${esc(m.root)}\n` + m.children.map((c) => line(c, 2)).join('');
}
function listFromMindmap(m) {
  const li = (n) => `<li>${n.emoji ? esc(n.emoji) + ' ' : ''}${esc(n.text)}${n.children ? `<ul>${n.children.map(li).join('')}</ul>` : ''}</li>`;
  return `<div class="mm-list" id="mmlist"><h3>🧠 ${esc(m.root)}</h3><ul>${m.children.map(li).join('')}</ul></div>`;
}

export function step2(el, ctx) {
  modeTabs(el, [['🌈 Sơ đồ màu', (box) => colorMap(box, ctx)], ['🗺️ Sơ đồ kéo thả', (box) => markmapView(box, ctx)]]);
}

/* Sơ đồ màu: vẽ SVG ngay trên máy từ sơ đồ của bài, bấm nhánh để ẩn/hiện, chế độ "Đố nhớ" che chữ để con tự nhớ. */
export function colorMap(el, { lesson }) {
  const m = lesson.mindmap;
  let collapsed = new Set(), quiz = false, revealed = new Set(), fit = false;
  const branchIds = () => layoutMindmap(m).nodes.filter((n) => n.depth >= 1 && n.kids.length).map((n) => n.id);
  function draw(keepScroll) {
    const lay = layoutMindmap(m, collapsed);
    const wrap = $('#mmc', el);
    const sx = wrap ? wrap.scrollLeft : null, sy = wrap ? wrap.scrollTop : null;
    const hidden = lay.nodes.filter((n) => n.depth > 0).length;
    // nosemgrep -- chữ trong SVG đã esc() trong mindmapSvg
    el.innerHTML = `
      <p class="why">💡 ${quiz ? 'Mỗi ô ❓ là một ý trong bài. Con nói ý đó trước, rồi chạm để xem mình nhớ đúng không!' : 'Mỗi nhánh một màu là một ý chính. Chạm vào nhánh để ẩn hoặc hiện các ý nhỏ bên trong.'}</p>
      <div class="row tools"><button class="btn ${quiz ? 'go' : 'ghost'}" id="mmquiz">${quiz ? '👀 Hiện hết chữ' : '🙈 Đố nhớ'}</button><button class="btn ghost" id="mmfold">${collapsed.size ? '🌳 Mở hết nhánh' : '🌱 Thu gọn nhánh'}</button><button class="btn ghost" id="mmfit">${fit ? '🔎 Phóng to' : '🔍 Vừa khung'}</button><button class="btn ghost" id="mmprint">🖨 In</button></div>
      ${quiz ? `<p class="phase">Con đã mở ${revealed.size}/${hidden} ô</p>` : ''}
      <div id="mmc" class="mm-wrap mm-scroll ${fit ? 'fit' : ''}">${mindmapSvg(lay, { quiz, revealed })}</div>
      ${quiz && revealed.size >= hidden && hidden ? '<div class="done small-done">🎉 Con đã nhớ lại cả sơ đồ. Giỏi quá!</div>' : ''}`;
    const c = $('#mmc', el);
    if (keepScroll && sx != null) { c.scrollLeft = sx; c.scrollTop = sy; }
    else if (!fit) { c.scrollLeft = Math.max(0, (c.scrollWidth - c.clientWidth) / 2); }
    el.querySelectorAll('.mm-node.tap').forEach((g) => {
      const act = () => {
        const id = g.dataset.id;
        if (g.dataset.act === 'reveal') { revealed.has(id) ? revealed.delete(id) : revealed.add(id); }
        else if (g.dataset.act === 'toggle') { collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); }
        draw(true);
      };
      g.addEventListener('click', act);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
    });
    $('#mmquiz', el).onclick = () => { quiz = !quiz; revealed = new Set(); if (quiz) collapsed = new Set(); draw(true); };
    $('#mmfold', el).onclick = () => { collapsed = collapsed.size ? new Set() : new Set(branchIds()); draw(false); };
    $('#mmfit', el).onclick = () => { fit = !fit; draw(false); };
    $('#mmprint', el).onclick = () => printOnly('mmc');
  }
  draw(false);
}

async function markmapView(el, { lesson }) {
  const m = lesson.mindmap;
  el.innerHTML = `
    <p class="why">💡 Sơ đồ tư duy cho con thấy các ý nối với nhau như cái cây – dễ nhớ hơn đọc chữ.</p>
    <div id="mmwrap" class="mm-wrap"><p class="muted">Đang vẽ sơ đồ…</p></div>
    <div class="row"><button class="btn ghost" id="print2">🖨 In</button></div>`;
  $('#print2', el).onclick = () => printOnly('mmwrap');
  const wrap = $('#mmwrap', el);
  try {
    await Promise.all([
      loadScript('https://cdn.jsdelivr.net/npm/d3@7'),
    ]);
    await loadScript('https://cdn.jsdelivr.net/npm/markmap-lib@0.17');
    await loadScript('https://cdn.jsdelivr.net/npm/markmap-view@0.17');
    const { Transformer } = window.markmap;
    const { root } = new Transformer().transform(mdFromMindmap(m));
    wrap.innerHTML = '<svg id="mmsvg" class="mm-svg"></svg>';
    window.markmap.Markmap.create('#mmsvg', { maxWidth: 220, paddingX: 12, duration: 300 }, root);
  } catch {
    wrap.innerHTML = listFromMindmap(m) + '<p class="muted small">(Không vẽ được sơ đồ đẹp, hiện dạng danh sách)</p>';
  }
}

/* ---------- ③ Học thuộc lòng ---------- */
export function buildPhases(chunks, reviewMode = false) {
  if (reviewMode) return [{ name: 'Ôn từng đoạn', units: chunks.map((t) => ({ text: t, levels: [4] })) }];
  const phases = [{ name: 'Từng đoạn nhỏ', units: chunks.map((t) => ({ text: t, levels: [0, 1, 2, 3, 4] })) }];
  if (chunks.length > 2) {
    const pairs = [];
    for (let i = 0; i < chunks.length; i += 2) pairs.push(chunks.slice(i, i + 2).join(' '));
    phases.push({ name: 'Ghép 2 đoạn', units: pairs.map((t) => ({ text: t, levels: [2, 3, 4] })) });
  }
  if (chunks.length > 1) phases.push({ name: 'Cả bài', units: [{ text: chunks.join(' '), levels: [2, 3, 4] }] });
  return phases;
}

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;

/** Hai cách học trong một bước: hàng nút chọn chế độ + khung nội dung. */
function modeTabs(el, modes, start = 0) {
  el.innerHTML = `<div class="modes" role="tablist">${modes.map((m, i) => `<button role="tab" data-m="${i}" class="${i === start ? 'on' : ''}">${esc(m[0])}</button>`).join('')}</div><div class="mode-box"></div>`; // nosemgrep -- mọi chữ từ bài đều qua esc()/markAnswer()
  const box = $('.mode-box', el);
  const open = (i) => {
    el.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', +b.dataset.m === i));
    window.speechSynthesis?.cancel?.();
    modes[i][1](box);
  };
  el.querySelectorAll('.modes button').forEach((b) => { b.onclick = () => open(+b.dataset.m); });
  open(start);
}

export function step3(el, ctx) {
  if (ctx.review) return ladder(el, ctx);
  modeTabs(el, [['🪜 Học theo bậc', (box) => ladder(box, ctx)], ['🙈 Tự che dần', (box) => coverPractice(box, ctx)]]);
}

/* Tự che dần: mỗi lần bấm "Che thêm" ẩn thêm 20% số chữ, chạm vào ô để hé chữ. Chỉ chạy trên máy, không lưu gì. */
export function coverPractice(el, { lesson }) {
  const parts = lesson.chunks.length > 1 ? [['Cả bài', lesson.chunks.join(' ')], ...lesson.chunks.map((t, i) => [`Đoạn ${i + 1}`, t])] : [['Cả bài', lesson.chunks.join(' ')]];
  let part = lesson.chunks.length > 2 ? 1 : 0, step = 0, seed = 1, revealed = new Set();
  const max = coverSteps();
  function draw() {
    const text = parts[part][1];
    const toks = tokenize(text);
    const hidden = coveredSet(text, step, seed);
    const words = toks.filter((t) => normWord(t.raw)).length;
    const pct = words ? Math.round((hidden.size / words) * 100) : 0;
    // nosemgrep -- mọi chữ từ bài đều qua esc()/markAnswer()
    el.innerHTML = `
      <p class="why">💡 Mỗi lần che thêm vài chữ, con đọc lại cả đoạn. Nhớ ra chữ bị che là con đang tự kiểm tra mình đó!</p>
      ${parts.length > 1 ? `<div class="row parts">${parts.map((p, i) => `<button class="btn ghost small-btn ${i === part ? 'on' : ''}" data-p="${i}">${esc(p[0])}</button>`).join('')}</div>` : ''}
      <div class="cover-meter"><span style="width:${pct}%"></span></div>
      <p class="phase">${step === 0 ? 'Chưa che chữ nào, con đọc cả đoạn trước nhé' : `Đang che ${pct}% số chữ · chạm vào ô để hé chữ`}</p>
      <div class="text-box">${toks.map((t, i) => {
        if (!hidden.has(i)) return esc(t.raw) + ' ';
        const shown = revealed.has(i);
        return `<button class="gap ${shown ? 'shown' : ''}" data-i="${i}" aria-label="${shown ? 'chữ đã hé, chạm để che lại' : 'chữ bị che, chạm để hé'}">${shown ? esc(t.raw) : '&nbsp;'.repeat(Math.min(8, Math.max(3, Array.from(t.raw).length)))}</button> `;
      }).join('')}</div>
      ${step >= max ? '<div class="done small-done">🎉 Che hết rồi! Con đọc thuộc cả đoạn mà không cần nhìn chữ nào. Giỏi quá!</div>' : ''}
      <div class="row"><button class="btn go" id="more" ${step >= max ? 'disabled' : ''}>🙈 Che thêm</button><button class="btn ghost" id="less" ${step <= 0 ? 'disabled' : ''}>↩ Bớt che</button></div>
      <div class="row tools"><button class="btn ghost" id="say">🔊 Đọc mẫu</button><button class="btn ghost" id="peekall" ${hidden.size ? '' : 'disabled'}>${revealed.size ? '🙈 Che lại' : '👁 Hé hết'}</button><button class="btn ghost" id="shuffle" ${step ? '' : 'disabled'}>🔀 Che chỗ khác</button></div>`;
    el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { part = +b.dataset.p; step = 0; revealed = new Set(); draw(); }; });
    el.querySelectorAll('.gap').forEach((b) => { b.onclick = () => { const i = +b.dataset.i; revealed.has(i) ? revealed.delete(i) : revealed.add(i); draw(); }; });
    $('#more', el).onclick = () => { step = Math.min(max, step + 1); revealed = new Set(); draw(); };
    $('#less', el).onclick = () => { step = Math.max(0, step - 1); revealed = new Set(); draw(); };
    $('#say', el).onclick = () => speak(text);
    $('#peekall', el).onclick = () => { revealed = revealed.size ? new Set() : new Set(hidden); draw(); };
    $('#shuffle', el).onclick = () => { seed += 1; revealed = new Set(); draw(); };
  }
  draw();
}

function ladder(el, { lesson, review, onDone }) {
  const kws = lesson.keyIdeas.flatMap((k) => k.keywords);
  const phases = buildPhases(lesson.chunks, review);
  let p = 0, u = 0, li = 0, peek = false, revealed = new Set(), heard = null;
  const results = [];
  const total = phases.reduce((n, ph) => n + ph.units.length, 0);
  const doneCount = () => phases.slice(0, p).reduce((n, ph) => n + ph.units.length, 0) + u;

  function draw() {
    if (p >= phases.length) {
      const score = results.length ? results.filter(Boolean).length / results.length : 1;
      el.innerHTML = `<div class="done"><div class="big-emoji">🎉</div><h2>Giỏi quá! Con đã thuộc bài!</h2><p>Con tự chấm đúng ${results.filter(Boolean).length}/${results.length} lần ở mức không nhìn.</p></div>`;
      onDone?.(score);
      return;
    }
    const ph = phases[p], unit = ph.units[u], level = unit.levels[li];
    const toks = maskText(unit.text, level, kws, u + p * 7 + 1);
    const levelNo = level;
    let body;
    if (level === 4 && !peek) body = `<div class="blank-box">🙈 Con đọc to cả đoạn từ trí nhớ nhé!</div>`;
    else if (level === 4) body = `<div class="text-box">${esc(unit.text)}</div>`;
    else body = `<div class="text-box">${toks.map((t, i) => {
      if (!t.hidden) return esc(t.raw) + ' ';
      const shown = revealed.has(i);
      const label = t.initial ? esc(t.initial) : '';
      return `<button class="gap ${shown ? 'shown' : ''}" data-i="${i}" aria-label="từ bị ẩn">${shown ? esc(t.raw) : label || '&nbsp;&nbsp;&nbsp;'}</button> `;
    }).join('')}</div>`;
    if (heard) body += `<div class="heard">${compareSpeech(unit.text, heard).map((w) => `<span class="${w.ok ? 'ok' : 'bad'}">${esc(w.word)}</span>`).join(' ')}</div>`;
    let actions;
    if (level === 0) actions = `<button class="btn go" id="next">Con đọc xong rồi ➜</button>`;
    else if (level === 4 && !peek) actions = `<button class="btn go" id="peek">👀 Xem lại</button>`;
    else actions = `<div class="row"><button class="btn good" id="right">✅ Đúng hết</button><button class="btn warn" id="wrong">🔁 Sai vài chỗ</button></div>`;
    el.innerHTML = `
      <p class="why">💡 Học thuộc từng đoạn nhỏ, che dần chữ: mỗi lần cố nhớ là não nhớ chắc hơn.</p>
      <div class="progress"><span style="width:${Math.round((doneCount() / total) * 100)}%"></span></div>
      <p class="phase">${esc(ph.name)} · đoạn ${u + 1}/${ph.units.length}</p>
      <div class="levels">${unit.levels.map((l, i) => `<i class="${i < li ? 'past' : i === li ? 'now' : ''}"></i>`).join('')}<span>${['Đọc cả đoạn', 'Ẩn một ít', 'Ẩn nhiều', 'Chỉ chữ cái đầu', 'Trống hoàn toàn'][levelNo]}</span></div>
      ${body}
      <div class="row tools"><button class="btn ghost" id="say">🔊 Đọc mẫu</button>${level >= 1 && SR() ? '<button class="btn ghost" id="mic">🎤 Con đọc</button>' : ''}${level >= 1 && level < 4 ? '<button class="btn ghost" id="show">👁 Xem hết</button>' : ''}</div>
      ${actions}`;
    $('#say', el).onclick = () => speak(unit.text);
    el.querySelectorAll('.gap').forEach((b) => { b.onclick = () => { revealed.has(+b.dataset.i) ? revealed.delete(+b.dataset.i) : revealed.add(+b.dataset.i); draw(); }; });
    const adv = (ok) => {
      heard = null; revealed = new Set(); peek = false;
      if (level === 4) results.push(ok);
      if (ok) { li++; if (li >= unit.levels.length) { li = 0; u++; if (u >= ph.units.length) { u = 0; p++; } } }
      else if (level === 4) li = Math.max(0, li - 1);
      draw();
    };
    if ($('#next', el)) $('#next', el).onclick = () => adv(true);
    if ($('#peek', el)) $('#peek', el).onclick = () => { peek = true; draw(); };
    if ($('#right', el)) $('#right', el).onclick = () => adv(true);
    if ($('#wrong', el)) $('#wrong', el).onclick = () => { if (level === 4) adv(false); else { revealed = new Set(toks.map((t, i) => (t.hidden ? i : -1)).filter((i) => i >= 0)); heard = null; draw(); } };
    if ($('#show', el)) $('#show', el).onclick = () => { revealed = new Set(toks.map((t, i) => (t.hidden ? i : -1)).filter((i) => i >= 0)); draw(); };
    if ($('#mic', el)) $('#mic', el).onclick = () => {
      const r = new (SR())();
      r.lang = 'vi-VN'; r.interimResults = false;
      r.onresult = (e) => { heard = Array.from(e.results).map((x) => x[0].transcript).join(' '); draw(); };
      r.onerror = () => toast('Chưa nghe được, con thử lại nhé');
      try { r.start(); toast('🎤 Con đọc đi, máy đang nghe…'); } catch { /* ignore */ }
    };
  }
  draw();
}

/* ---------- ④ Tự kiểm tra ---------- */
export function buildDeck(lesson) {
  const pools = [
    lesson.flashcards.map((f) => ({ kind: 'flash', ...f })),
    lesson.cloze.map((c) => ({ kind: 'cloze', ...c })),
    lesson.quiz.map((q) => ({ kind: 'quiz', ...q })),
  ].map(shuffle);
  const out = [];
  while (pools.some((x) => x.length)) for (const pl of pools) if (pl.length) out.push(pl.shift());
  return out;
}

export function step4(el, ctx) {
  modeTabs(el, [['🔀 Trộn cả 3 kiểu', (box) => mixedDeck(box, ctx)], ['❓ Câu đố 5 câu', (box) => quickQuiz(box, ctx)]]);
}

/** Tô đậm đáp án trong đoạn bài (đã escape) để bé thấy câu trả lời nằm ở đâu. */
export function markAnswer(source, answer) {
  const s = esc(source), a = esc(answer);
  const i = a ? s.toLowerCase().indexOf(a.toLowerCase()) : -1;
  return i < 0 ? s : `${s.slice(0, i)}<mark>${s.slice(i, i + a.length)}</mark>${s.slice(i + a.length)}`;
}

/* Câu đố 5 câu: tạo từ chính bài bằng quy tắc trên máy (không gọi AI); chọn sai thì hiện lại đoạn bài có đáp án. */
export function quickQuiz(el, { lesson, onDone }) {
  let qs = [], n = 0, right = 0;
  const start = () => { qs = buildQuiz(lesson, { count: 5 }); n = 0; right = 0; draw(); };
  function draw() {
    if (!qs.length) { el.innerHTML = '<p class="muted">Bài ngắn quá nên chưa tạo được câu đố. Con thử kiểu "Trộn cả 3 kiểu" nhé.</p>'; return; }
    if (n >= qs.length) {
      const score = right / qs.length;
      el.innerHTML = `<div class="done"><div class="big-emoji">${score >= 0.8 ? '🏆' : score >= 0.5 ? '👍' : '💪'}</div><h2>Con đúng ${right}/${qs.length} câu</h2><p class="stars">${'⭐'.repeat(right) || '—'}</p><p>${score >= 0.8 ? 'Tuyệt vời, con nhớ bài rất chắc!' : 'Con đọc lại các đoạn vừa sai rồi làm bộ khác nhé.'}</p><button class="btn go" id="again">🔁 Làm bộ câu khác</button></div>`; // nosemgrep -- mọi chữ từ bài đều qua esc()/markAnswer()
      $('#again', el).onclick = start;
      onDone?.(score);
      return;
    }
    const q = qs[n];
    const letters = ['A', 'B', 'C', 'D'];
    // nosemgrep -- mọi chữ từ bài đều qua esc()/markAnswer()
    el.innerHTML = `
      <p class="why">💡 Câu hỏi lấy từ chính bài của con. Chọn sai cũng không sao, con sẽ thấy câu trả lời nằm ở đoạn nào.</p>
      <div class="progress"><span style="width:${Math.round((n / qs.length) * 100)}%"></span></div>
      <p class="phase">Câu ${n + 1} trên ${qs.length} · ⭐ ${right}</p>
      <div class="card"><div class="tag">❓ Chọn từ đúng điền vào chỗ trống</div>
        <p class="cloze">${esc(q.q).replace('___', '<span class="blank">_____</span>')}</p>
        <div class="choices">${q.choices.map((c, i) => `<button class="btn opt" data-i="${i}"><b>${letters[i]}.</b> ${esc(c)}</button>`).join('')}</div>
        <div class="source" id="src" hidden><div class="tag">📖 Đoạn bài có câu trả lời</div><p>${markAnswer(q.source, q.choices[q.answer])}</p><button class="btn ghost" id="srcsay">🔊 Đọc đoạn này</button></div>
      </div>
      <div id="fb" class="fb"></div><button class="btn go" id="nx" hidden>${n + 1 < qs.length ? 'Câu tiếp ➜' : 'Xem kết quả 🏁'}</button>`;
    el.querySelectorAll('.choices button').forEach((b) => {
      b.onclick = () => {
        const ok = +b.dataset.i === q.answer;
        el.querySelectorAll('.choices button').forEach((x) => { x.disabled = true; if (+x.dataset.i === q.answer) x.classList.add('right'); });
        $('.blank', el).textContent = q.choices[q.answer];
        $('.blank', el).classList.add(ok ? 'right' : 'wrong');
        if (ok) { right++; $('#fb', el).innerHTML = `<span class="praise">${['Giỏi lắm! 🎉', 'Chính xác! 👏', 'Siêu quá! 🌟'][Math.floor(Math.random() * 3)]}</span>`; } // nosemgrep -- mọi chữ từ bài đều qua esc()/markAnswer()
        else { b.classList.add('wrong'); $('#src', el).hidden = false; $('#fb', el).innerHTML = '<span class="oops">Chưa đúng. Con đọc lại đoạn bài ở trên nhé 💪</span>'; }
        $('#nx', el).hidden = false;
      };
    });
    $('#srcsay', el).onclick = () => speak(q.source);
    $('#nx', el).onclick = () => { n++; draw(); };
  }
  start();
}

function mixedDeck(el, { lesson, onDone }) {
  const deck = buildDeck(lesson);
  const total = deck.length;
  const queue = [...deck];
  let firstTry = 0, stars = 0;
  const seen = new Set();
  const answers = lesson.cloze.map((c) => c.answer);

  function finish() {
    const score = total ? firstTry / total : 1;
    el.innerHTML = `<div class="done"><div class="big-emoji">${score >= 0.7 ? '🏆' : '💪'}</div><h2>${score >= 0.7 ? 'Tuyệt vời!' : 'Cố lên, con sắp thuộc rồi!'}</h2><p class="stars">${'⭐'.repeat(stars) || '—'}</p><p>Đúng ngay lần đầu: ${firstTry}/${total}</p></div>`;
    onDone?.(score);
  }
  function result(item, ok) {
    const first = !seen.has(item);
    seen.add(item);
    if (ok && first) { firstTry++; stars++; }
    if (!ok) { item._miss = (item._miss || 0) + 1; if (item._miss <= 2) queue.push(item); }
    const nextBtn = el.querySelector('#nx');
    if (nextBtn) nextBtn.hidden = false;
    const fb = el.querySelector('#fb');
    if (fb) fb.innerHTML = ok ? `<span class="praise">${['Giỏi lắm! 🎉', 'Chính xác! 👏', 'Siêu quá! 🌟'][Math.floor(Math.random() * 3)]}</span>` : '<span class="oops">Chưa đúng, mình sẽ ôn lại câu này sau nhé 💪</span>';
  }
  function draw() {
    if (!queue.length) return finish();
    const item = queue.shift();
    const head = `<p class="why">💡 Tự trả lời không nhìn bài là cách nhớ lâu nhất – sai cũng không sao!</p><div class="progress"><span style="width:${Math.round(((total - queue.length - 1) / total) * 100)}%"></span></div><p class="phase">⭐ ${stars} · còn ${queue.length + 1} câu</p>`;
    const next = '<div id="fb" class="fb"></div><button class="btn go" id="nx" hidden>Câu tiếp ➜</button>';
    if (item.kind === 'flash') {
      el.innerHTML = `${head}<div class="card flip" id="card"><div class="tag">🃏 Thẻ nhớ</div><h3>${esc(item.q)}</h3><div id="ans" hidden><hr><p class="answer">${esc(item.a)}</p></div><button class="btn go" id="flip">Lật thẻ</button></div><div class="row rate" id="rate" hidden><button class="btn good" data-r="1">😀 Nhớ rõ</button><button class="btn warn" data-r="0">😐 Hơi quên</button><button class="btn bad" data-r="0">😟 Quên</button></div>${next}`;
      $('#flip', el).onclick = () => { $('#ans', el).hidden = false; $('#flip', el).hidden = true; $('#rate', el).hidden = false; };
      el.querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => { $('#rate', el).hidden = true; result(item, b.dataset.r === '1'); }; });
    } else if (item.kind === 'cloze') {
      const sent = esc(item.sentence).replace('___', '<span class="blank">_____</span>');
      const opts = shuffle([item.answer, ...shuffle(answers.filter((a) => normWord(a) !== normWord(item.answer))).slice(0, 2)]);
      el.innerHTML = `${head}<div class="card"><div class="tag">✏️ Điền từ</div><p class="cloze">${sent}</p><div class="row"><input id="inp" autocomplete="off" placeholder="Gõ từ còn thiếu" /><button class="btn go" id="chk">Kiểm tra</button></div><button class="btn ghost" id="hint">💡 Gợi ý</button><div class="row" id="opts"></div></div>${next}`;
      const done = (ok) => {
        $('#chk', el).disabled = true; $('#inp', el).disabled = true;
        $('.blank', el).textContent = item.answer; $('.blank', el).classList.add(ok ? 'right' : 'wrong');
        result(item, ok);
      };
      $('#chk', el).onclick = () => done(sameAnswer($('#inp', el).value, item.answer));
      $('#inp', el).onkeydown = (e) => { if (e.key === 'Enter') $('#chk', el).click(); };
      $('#hint', el).onclick = () => {
        $('#hint', el).hidden = true;
        const o = $('#opts', el);
        o.innerHTML = opts.map((x) => `<button class="btn opt">${esc(x)}</button>`).join('');
        o.querySelectorAll('button').forEach((b) => { b.onclick = () => done(sameAnswer(b.textContent, item.answer)); });
      };
    } else {
      el.innerHTML = `${head}<div class="card"><div class="tag">❓ Trắc nghiệm</div><h3>${esc(item.q)}</h3><div class="choices">${item.choices.map((c, i) => `<button class="btn opt" data-i="${i}">${esc(c)}</button>`).join('')}</div><p class="explain" id="ex" hidden>${esc(item.explain)}</p></div>${next}`;
      el.querySelectorAll('.choices button').forEach((b) => {
        b.onclick = () => {
          const ok = +b.dataset.i === item.answer;
          el.querySelectorAll('.choices button').forEach((x) => { x.disabled = true; if (+x.dataset.i === item.answer) x.classList.add('right'); });
          if (!ok) b.classList.add('wrong');
          if (item.explain) $('#ex', el).hidden = false;
          result(item, ok);
        };
      });
    }
    $('#nx', el).onclick = draw;
  }
  if (!total) { el.innerHTML = '<p class="muted">Bài này chưa có câu hỏi.</p>'; return; }
  draw();
}

/* ---------- ⑤ Mẹo nhớ & tự giải thích ---------- */
export function step5(el, { lesson }) {
  const m = lesson.mnemonic;
  el.innerHTML = `
    <p class="why">💡 Mẹo nhớ và tự giải thích bằng lời của mình giúp não gắn bài vào những điều con đã biết.</p>
    ${m ? `<div class="mnemonic"><div class="tag">${{ acrostic: '🔤 Chữ đầu', rhyme: '🎵 Câu vần', story: '📖 Câu chuyện' }[m.type]}</div><p class="mn-text">${esc(m.text).replace(/\n/g, '<br>')}</p>${m.explain ? `<p class="small">${esc(m.explain)}</p>` : ''}<button class="btn ghost" id="mnsay">🔊 Đọc</button></div>` : ''}
    <div class="selfcheck"><h3>🗣 Con thử giải thích cho bố mẹ nghe</h3><ol>${lesson.selfCheck.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>
    <div class="initials"><div class="tag">Gợi ý chữ cái đầu của đoạn mở đầu</div><p>${esc(initialsLine(lesson.chunks[0]))}</p></div>`;
  const b = $('#mnsay', el);
  if (b) b.onclick = () => speak(m.text);
}
