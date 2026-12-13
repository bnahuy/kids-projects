import { planFromText, sanitizePlan, EXAMPLES, MAX_INPUT } from './planner.js';
import { buildVariants } from './variants.js';
import { renderPreview } from './preview.js';
import { sheetsHtml } from './sheet.js';
import { SHEET_FALLBACK_NOTE, aiPageCount, loadSheet, sheetToOutline, skeletonHtml, aiSheetHtml } from './sheetai.js';
import { upgradeStickers, fetchBlob, onQuotaExhausted, aiExhausted, aiNote, onProvider, creditText, markNoSession } from './sticker.js';
import { ensureSession } from './session.js';

const $ = (id) => document.getElementById(id);
const screens = ['home', 'loading', 'results'];
const state = { plan: null, mode: { easy: 'color', hard: 'color' }, cache: {}, pv: { easy: null, hard: null }, token: 0, sheets: {}, sheetFail: {}, print: 0 };

function show(name) {
  for (const s of screens) $('screen-' + s).hidden = s !== name;
  window.scrollTo(0, 0);
}

/** Hỏi AI qua Worker; lỗi/quá 8 giây thì dùng bộ từ khoá ở trình duyệt. */
export async function getPlan(text) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  const post = () =>
    fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: ctrl.signal });
  try {
    let res = await post();
    if (res.status === 401 && (await ensureSession({ force: true }))) res = await post();
    if (!res.ok) throw new Error('http ' + res.status);
    const data = await res.json();
    const plan = sanitizePlan(data.plan);
    if (!plan) throw new Error('bad plan');
    plan.source = data.plan.source || 'ai';
    return plan;
  } catch {
    return planFromText(text);
  } finally {
    clearTimeout(timer);
  }
}

function variantFor(level) {
  const key = level + ':' + state.mode[level];
  if (!state.cache[key]) {
    const outline = state.mode[level] === 'outline';
    state.cache[key] = buildVariants(state.plan, { outline })[level];
  }
  return state.cache[key];
}

/** Số tờ A4: ảnh AI = 1 (Dễ) / 2 (Khó); dùng trang code (hết lượt/lỗi) thì theo bản code. */
function a4Count(level) {
  return aiExhausted() || state.sheetFail[level] ? variantFor(level).pages.length : aiPageCount(level);
}

function cardHtml(level) {
  const v = variantFor(level);
  const hard = level === 'hard';
  const mode = state.mode[level];
  const mins = mode === 'outline' ? v.minutes.outline : v.minutes.color;
  const mats = v.materials
    .map((m, i) => `<li><label><input type="checkbox"> <span>${m.emoji} ${m.label}</span></label></li>`)
    .join('');
  const steps = v.steps.map((s) => `<li>${s}</li>`).join('');
  return (
    `<article class="card ${level}" data-level="${level}">` +
    `<h3>${hard ? 'Mẫu Khó ⭐⭐⭐' : 'Mẫu Dễ ⭐'}</h3>` +
    `<div class="pv${state.pv[level] || aiExhausted() ? '' : ' shimmer'}">${state.pv[level] ? `<img src="${state.pv[level]}" alt="Ảnh mô hình do AI vẽ">` : renderPreview(v)}</div>` +
    `<div class="meta"><span class="badge">⏱ khoảng ${mins} phút</span><span class="badge">📄 ${a4Count(level)} tờ A4</span><span class="badge">${hard ? '📦 khối gấp 3D' : '🧍 thẻ phẳng đứng'}</span></div>` +
    `<div class="mode" role="group" aria-label="Cách in"><button type="button" data-mode="color" aria-pressed="${mode === 'color'}">🎨 In màu</button><button type="button" data-mode="outline" aria-pressed="${mode === 'outline'}">✏️ In nét để tô</button></div>` +
    `<details class="sec" open><summary>🧺 Đồ cần chuẩn bị</summary><ul class="mat">${mats}</ul></details>` +
    `<details class="sec" ${hard ? '' : 'open'}><summary>📋 Các bước làm</summary><ol class="steps">${steps}</ol></details>` +
    `<div class="safe">👩‍👧 ${v.safety}</div>` +
    `<button class="go print-btn" type="button" data-print="${level}">🖨️ In mẫu</button>` +
    `</article>`
  );
}

function planParam(plan) {
  const slim = {
    title: plan.title, ground: plan.ground, sky: plan.sky,
    items: plan.items.map((i) => ({ type: i.type, label: i.label, variant: i.variant, count: i.count })),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(slim));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Ảnh xem trước bằng AI: tải lần lượt từng mẫu, SVG vẫn hiện trong lúc chờ. */
async function loadPreviews() {
  const token = state.token;
  for (const level of ['easy', 'hard']) {
    if (token !== state.token) return;
    const r = await fetchBlob(`/api/img/preview?level=${level}&plan=${planParam(state.plan)}`);
    if (token !== state.token) return;
    const box = document.querySelector(`.card.${level} .pv`);
    if (r) {
      state.pv[level] = URL.createObjectURL(r.blob);
      if (box) box.innerHTML = `<img src="${state.pv[level]}" alt="Ảnh mô hình do AI vẽ">`;
    }
    if (box) box.classList.remove('shimmer');
  }
}

function showQuotaNote() {
  for (const id of ['ai-note', 'print-ai-note']) {
    const el = $(id);
    if (el) {
      el.textContent = '🎨 ' + aiNote();
      el.hidden = false;
    }
  }
  document.querySelectorAll('.pv.shimmer').forEach((n) => n.classList.remove('shimmer'));
}

function updateCredit() {
  const el = $('ai-credit');
  if (el) el.textContent = creditText();
}

function renderResults() {
  $('res-title').textContent = state.plan.title;
  $('res-src').textContent = state.plan.source === 'ai' ? '🤖 Mẫu được gợi ý bằng AI' : '📚 Mẫu được tạo từ gợi ý có sẵn';
  $('cards').innerHTML = cardHtml('easy') + cardHtml('hard');
  show('results');
  updateCredit();
  loadPreviews();
}

function rerender(level) {
  const old = document.querySelector(`.card.${level}`);
  const open = [...old.querySelectorAll('details')].map((d) => d.open);
  const tmp = document.createElement('div');
  tmp.innerHTML = cardHtml(level);
  const nu = tmp.firstElementChild;
  nu.querySelectorAll('details').forEach((d, i) => (d.open = open[i]));
  old.replaceWith(nu);
}

async function submit(text) {
  text = text.trim().slice(0, MAX_INPUT);
  if (!text) {
    $('hint').textContent = 'Con hãy gõ hoặc nói ý của con nhé! 😊';
    $('q').focus();
    return;
  }
  $('hint').textContent = '';
  show('loading');
  state.cache = {};
  state.token++;
  state.pv.easy && URL.revokeObjectURL(state.pv.easy);
  state.pv.hard && URL.revokeObjectURL(state.pv.hard);
  state.pv = { easy: null, hard: null };
  for (const l of Object.values(state.sheets)) l.forEach((r) => { URL.revokeObjectURL(r.url); r.outline && URL.revokeObjectURL(r.outline); });
  state.sheets = {};
  state.sheetFail = {};
  state.mode = { easy: 'color', hard: 'color' };
  // Turnstile chạy khi bé bấm "Tạo mẫu"; không tải được thì vẫn đi tiếp với hình vẽ sẵn/ảnh đã cache.
  const sessionOk = await ensureSession();
  state.plan = await getPlan(text);
  try {
    renderResults();
    if (!sessionOk) markNoSession();
    history.replaceState(null, '', '?q=' + encodeURIComponent(text));
  } catch (e) {
    console.error(e);
    show('home');
    $('hint').textContent = 'Ôi, có lỗi rồi. Con thử mô tả khác nhé!';
  }
}

const planTitle = () => state.plan.title;

function showPrintNote(on) {
  const el = $('print-ai-note');
  if (on) el.textContent = '🎨 ' + SHEET_FALLBACK_NOTE;
  el.hidden = !on && !aiExhausted();
  if (!on && aiExhausted()) el.textContent = '🎨 ' + aiNote();
}

/** Trang in bằng code (vẽ sẵn): dùng khi chưa có/không vẽ được trang AI. */
function renderCodeSheets(level, note) {
  const v = variantFor(level);
  $('print-root').innerHTML = sheetsHtml(v);
  $('print-info').textContent = `${planTitle()} • ${level === 'hard' ? 'Mẫu Khó' : 'Mẫu Dễ'} • ${v.pages.length} tờ A4`;
  $('print-regen').hidden = true;
  showPrintNote(note);
  upgradeStickers($('print-root'), { outline: v.outline }).catch((e) => console.warn(e));
  fitPrintZoom();
}

async function sheetSrc(level, i) {
  const rec = state.sheets[level]?.[i];
  if (!rec) return null;
  if (state.mode[level] !== 'outline') return rec.url;
  rec.outline ||= await sheetToOutline(rec.blob).catch(() => null);
  return rec.outline || rec.url;
}

async function renderAiSheets(level) {
  const n = aiPageCount(level);
  const urls = [];
  for (let i = 0; i < n; i++) urls.push(await sheetSrc(level, i));
  $('print-root').innerHTML = aiSheetHtml(urls, planTitle());
  $('print-info').textContent = `${planTitle()} • ${level === 'hard' ? 'Mẫu Khó' : 'Mẫu Dễ'} • ${n} tờ A4` + (state.mode[level] === 'outline' ? ' • nét để tô' : '');
  showPrintNote(false);
  const rg = $('print-regen');
  rg.hidden = aiExhausted();
  rg.innerHTML = Array.from({ length: n }, (_, i) => `<button type="button" class="regen" data-regen="${i}">🔄 Vẽ lại ${n > 1 ? 'trang ' + (i + 1) : 'trang này'}</button>`).join(' ');
  fitPrintZoom();
}

async function openPrint(level) {
  const my = ++state.print;
  state.printLevel = level;
  $('print-view').hidden = false;
  document.body.style.overflow = 'hidden';
  $('print-info').textContent = `${planTitle()} • ${level === 'hard' ? 'Mẫu Khó' : 'Mẫu Dễ'}`;
  if (aiExhausted() || state.sheetFail[level]) {
    renderCodeSheets(level, !!state.sheetFail[level]);
    return;
  }
  if (!state.sheets[level]) {
    const n = aiPageCount(level);
    $('print-root').innerHTML = skeletonHtml(n);
    $('print-regen').hidden = true;
    showPrintNote(false);
    fitPrintZoom();
    let done = 0;
    const param = planParam(state.plan);
    const res = await Promise.all(Array.from({ length: n }, (_, i) =>
      loadSheet(param, level, i + 1).then((r) => {
        done++;
        const el = document.querySelector(`#print-root [data-page="${i + 1}"] [data-prog]`);
        if (el) el.textContent = r ? `Trang ${i + 1}/${n}: xong` : `Trang ${i + 1}/${n}: chưa vẽ được`;
        return r;
      })));
    if (res.every(Boolean)) state.sheets[level] = res;
    else {
      res.forEach((r) => r && URL.revokeObjectURL(r.url));
      state.sheetFail[level] = true;
      rerender(level);
    }
    if (my !== state.print || $('print-view').hidden) return;
  }
  if (state.sheetFail[level]) renderCodeSheets(level, true);
  else await renderAiSheets(level);
}

async function regenSheet(level, i) {
  const btn = document.querySelector(`#print-regen [data-regen="${i}"]`);
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang vẽ lại… (20–40 giây)'; }
  const r = await loadSheet(planParam(state.plan), level, i + 1, true);
  if (r && state.sheets[level]) {
    const old = state.sheets[level][i];
    URL.revokeObjectURL(old.url);
    old.outline && URL.revokeObjectURL(old.outline);
    state.sheets[level][i] = r;
    if (!$('print-view').hidden) await renderAiSheets(level);
  } else {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Chưa vẽ lại được, thử lại'; }
    if (aiExhausted()) showQuotaNote();
  }
}

function fitPrintZoom() {
  const w = $('print-view').clientWidth - 24;
  const z = Math.min(1, Math.max(0.3, w / (210 * 3.7795)));
  $('print-root').style.setProperty('--z', z.toFixed(3));
}
function closePrint() {
  state.print++;
  $('print-regen').hidden = true;
  $('print-view').hidden = true;
  $('print-root').innerHTML = '';
  document.body.style.overflow = '';
}

function init() {
  onQuotaExhausted(showQuotaNote);
  onProvider(updateCredit);
  $('chips').innerHTML = EXAMPLES.map((e, i) => `<button type="button" class="chip" data-i="${i}">${e.emoji} ${e.text}</button>`).join('');
  $('chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    $('q').value = EXAMPLES[+b.dataset.i].text;
    $('q').focus();
  });
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    submit($('q').value);
  });
  $('q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit($('q').value);
    }
  });
  $('back').addEventListener('click', () => {
    history.replaceState(null, '', location.pathname);
    show('home');
  });
  $('brand').addEventListener('click', (e) => {
    e.preventDefault();
    closePrint();
    show('home');
  });
  $('cards').addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) {
      const level = m.closest('.card').dataset.level;
      state.mode[level] = m.dataset.mode;
      rerender(level);
      return;
    }
    const p = e.target.closest('[data-print]');
    if (p) openPrint(p.dataset.print);
  });
  $('print-back').addEventListener('click', closePrint);
  $('print-regen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-regen]');
    if (b && state.printLevel) regenSheet(state.printLevel, +b.dataset.regen);
  });
  $('print-go').addEventListener('click', () => window.print());
  window.addEventListener('resize', () => !$('print-view').hidden && fitPrintZoom());
  document.addEventListener('keydown', (e) => e.key === 'Escape' && !$('print-view').hidden && closePrint());

  // Nhập bằng giọng nói (nếu trình duyệt hỗ trợ)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const mic = $('mic');
    mic.hidden = false;
    let rec = null;
    mic.addEventListener('click', () => {
      if (rec) {
        rec.stop();
        return;
      }
      rec = new SR();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const t = [...ev.results].map((r) => r[0].transcript).join(' ');
        $('q').value = ($('q').value ? $('q').value + ' ' : '') + t;
      };
      rec.onend = () => {
        rec = null;
        mic.classList.remove('on');
      };
      rec.onerror = () => {
        $('hint').textContent = 'Mình chưa nghe được. Con thử lại hoặc gõ chữ nhé!';
      };
      mic.classList.add('on');
      rec.start();
    });
  }

  const q = new URLSearchParams(location.search).get('q');
  if (q) {
    $('q').value = q;
    submit(q);
  }
}

if (typeof document !== 'undefined') init();
