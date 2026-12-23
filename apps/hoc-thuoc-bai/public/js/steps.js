import { esc, $, shuffle, loadScript, toast, speak } from './util.js';
import { maskText, initialsLine, compareSpeech, sameAnswer, normWord } from './mask.js';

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

export async function step2(el, { lesson }) {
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

export function step3(el, { lesson, review, onDone }) {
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

export function step4(el, { lesson, onDone }) {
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
