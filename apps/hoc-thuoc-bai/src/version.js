// Số phiên bản và tự tải lại khi có bản mới (giống các app khác của trang Quản lý app).
// Cần binding version_metadata tên CF_VERSION (wrangler.jsonc). Mỗi lần deploy Cloudflare tự đổi id và thời gian,
// nên số phiên bản (năm.tháng.ngày-giờphút, giờ VN) tự tăng, không cần sửa tay.
// /__version trả {v, id, at}; /__v.js hiện số phiên bản ở góc trang 6 giây rồi mờ đi, thêm một dòng nhỏ cuối trang,
// kiểm bản mới mỗi 5 phút và khi mở lại trang; thấy cùng một bản mới hai lần cách 20 giây thì tự tải lại
// (đang gõ dở thì chỉ hiện nút Tải lại; tối đa 2 lần tự tải trong 10 phút).
export function verInfo(env) {
  const m = (env && env.CF_VERSION) || {};
  const ts = m.timestamp || '';
  const d = ts && Number.isFinite(Date.parse(ts)) ? new Date(Date.parse(ts) + 7 * 3600e3).toISOString() : '';
  const v = d ? `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}-${d.slice(11, 13)}${d.slice(14, 16)}` : 'dev';
  return { v, id: String(m.id || 'dev').slice(0, 64), at: ts };
}

const CLIENT = "(()=>{if(window.__verOn)return;window.__verOn=1;const cur=__ID__,lab=__V__;" +
  "const t=document.createElement('div');t.id='__ver';t.textContent='v'+lab;t.title='Phiên bản '+lab;" +
  "t.style.cssText='position:fixed;left:6px;bottom:calc(4px + env(safe-area-inset-bottom));z-index:2147483000;font:10px/1.4 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:1px 6px;border-radius:8px;opacity:.55;pointer-events:none';" +
  "document.body.appendChild(t);setTimeout(()=>{t.style.transition='opacity 1s';t.style.opacity='0'},6000);" +
  "const f=document.createElement('div');f.id='__verf';f.textContent='Phiên bản '+lab;f.style.cssText='text-align:center;font:11px/1.6 system-ui,sans-serif;opacity:.5;padding:10px 0 calc(10px + env(safe-area-inset-bottom));clear:both';document.body.appendChild(f);" +
  "let busy=0,seen=null;" +
  "const typing=()=>{const a=document.activeElement;return a&&(a.isContentEditable||((a.tagName==='INPUT'||a.tagName==='TEXTAREA')&&a.value))};" +
  "const bar=(txt,btn)=>{let b=document.getElementById('__verbar');if(!b){b=document.createElement('div');b.id='__verbar';b.style.cssText='position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:2147483001;background:#1f6feb;color:#fff;font:14px system-ui,sans-serif;padding:8px 14px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center';document.body.appendChild(b)}" +
  "b.textContent=txt;if(btn){const k=document.createElement('button');k.textContent='Tải lại';k.style.cssText='background:#fff;color:#1f6feb;border:0;border-radius:8px;padding:4px 10px;font-weight:600';k.onclick=()=>go(1);b.appendChild(k)}};" +
  "const go=async f=>{if(busy)return;if(!f&&typing()){bar('Có phiên bản mới',1);return}busy=1;bar('Đang cập nhật phiên bản mới…');" +
  "try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r){await r.update();if(r.waiting)r.waiting.postMessage({type:'SKIP_WAITING'})}}catch(e){}" +
  "setTimeout(()=>location.reload(),700)};" +
  "const chk=async()=>{if(busy||!navigator.onLine)return;try{const r=await fetch('/__version?t='+Date.now(),{cache:'no-store',credentials:'same-origin'});if(!r.ok||r.redirected)return;const j=await r.json();" +
  "if(!j.id||j.id===cur||j.id==='dev'){seen=null;return}if(seen!==j.id){seen=j.id;setTimeout(chk,20000);return}" +
  "const k='__verN',n=JSON.parse(sessionStorage.getItem(k)||'[]').filter(x=>Date.now()-x<600000);if(n.length>=2){bar('Có phiên bản mới',1);return}n.push(Date.now());sessionStorage.setItem(k,JSON.stringify(n));go(0)}catch(e){}};" +
  "setTimeout(chk,8000);setInterval(chk,300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)chk()});addEventListener('online',chk);addEventListener('focus',chk)})();";

// JSON.stringify rồi thay "<" để chuỗi không thể đóng thẻ script hay chèn HTML.
const lit = (s) => JSON.stringify(String(s)).replace(/</g, '\\u003c');

export function versionResponse(env, path) {
  const vi = verInfo(env);
  if (path === '/__version') {
    return new Response(JSON.stringify(vi), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  }
  const js = CLIENT.replace('__ID__', lit(vi.id)).replace('__V__', lit(vi.v));
  return new Response(js, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' } });
}
