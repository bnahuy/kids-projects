# Spec v3 – Gemini (Nano Banana) + chống lạm dụng

## Đã tạo sẵn trên Cloudflare (không cần tạo lại)
- Turnstile widget: sitekey công khai `0x4AAAAAAGtaW4rAE00oCw8s` (domains: mo-hinh-3d.bnahuy.workers.dev, localhost). Secret đã lưu thành Worker secret `TURNSTILE_SECRET`.
- AI Gateway id `mo-hinh-3d` (account `0c857ce5c1728e36f2cd452301fcf06c`), log bật, rate limit 20 req/60s.
- Người dùng sẽ tự thêm Worker secret `GEMINI_API_KEY`. Code PHẢI chạy bình thường khi chưa có key (dùng FLUX như hiện tại).

## 1. Provider ảnh
- `src/providers/gemini.js`: gọi qua AI Gateway:
  `POST https://gateway.ai.cloudflare.com/v1/{CF_ACCOUNT_ID}/{AI_GATEWAY_ID}/google-ai-studio/v1beta/models/{GEMINI_IMAGE_MODEL}:generateContent`
  header `x-goog-api-key: env.GEMINI_API_KEY`, body `{contents:[{parts:[{text}, (optional) {inline_data:{mime_type,data}} ]}], generationConfig:{responseModalities:["IMAGE"]}}`. Lấy `candidates[0].content.parts[].inlineData.data` (cũng chấp nhận `inline_data`). Timeout 25s.
  Nếu gateway lỗi 5xx/network → thử gọi thẳng `https://generativelanguage.googleapis.com/...` một lần.
- Đính kèm `docs/style-ref.png` làm ảnh tham chiếu phong cách cho sticker (copy vào `public/assets/style-ref.png`, Worker đọc qua `env.ASSETS.fetch`). Prompt: "Draw <subject> in exactly the same cute style as the reference image…".
- `src/providers/flux.js`: tách code FLUX hiện có ra đây.
- Chọn provider: `GEMINI_API_KEY` có → Gemini; lỗi 429/quota/billing hoặc vượt cap Gemini → fallback FLUX → fallback SVG (429 cho client).
- KV key có provider: `stk:v2:<provider>:…`, `pre:v2:<provider>:…` (ảnh Gemini và FLUX không lẫn nhau). Ảnh FLUX cũ vẫn đọc được với key v1 khi provider=flux.
- Vars trong `wrangler.jsonc`: `CF_ACCOUNT_ID`, `AI_GATEWAY_ID="mo-hinh-3d"`, `GEMINI_IMAGE_MODEL="gemini-3.1-flash-lite-image"`, `GEMINI_DAILY_CAP="40"`, `FLUX_DAILY_CAP="70"`, `TURNSTILE_SITEKEY`. KHÔNG bao giờ để key/secret trong repo, log hay response lỗi (test: response lỗi không chứa giá trị key).

## 2. Turnstile
- Client: render Turnstile (invisible/managed) khi bé bấm "Tạo mẫu"; lấy token, gọi `POST /api/session` với token.
- Worker `/api/session`: verify token với `https://challenges.cloudflare.com/turnstile/v0/siteverify` (secret `TURNSTILE_SECRET`, remoteip), nếu ok trả cookie `mh3d_s` = HMAC-signed (secret = TURNSTILE_SECRET) `{exp: now+2h, ip-hash}`; HttpOnly, Secure, SameSite=Strict.
- `/api/plan` và `/api/img/*` yêu cầu cookie hợp lệ **chỉ khi phải gọi AI mới**; ảnh đã cache trong KV thì phục vụ tự do (immutable). Thiếu/sai cookie → 401 `{"error":"need_session"}` → client chạy lại Turnstile 1 lần.
- Nếu `TURNSTILE_SECRET` chưa có (local dev) → bỏ qua kiểm tra.
- Kiểm tra header `Origin`/`Referer` thuộc domain của mình cho các route AI.

## 3. Giới hạn
- Cap riêng mỗi provider/ngày (KV `quota:<provider>:<yyyy-mm-dd>`), rate limit theo IP như hiện tại; thêm cap theo session: tối đa 12 ảnh mới/session.
- Hiện trên UI (nhỏ, góc dưới): "Hình vẽ bởi Gemini" / "Hình vẽ bởi FLUX" / "Hình vẽ sẵn".

## 4. Tài liệu
- README app: mục "Bật Gemini" – lấy key ở aistudio.google.com/apikey, giới hạn key chỉ Generative Language API, đặt budget alert; dán vào Cloudflare Worker → Settings → Variables and Secrets → Add → Type Secret → `GEMINI_API_KEY`. Lưu ý không commit key, dùng `.dev.vars` khi chạy local (đảm bảo `.dev.vars` trong .gitignore).

## Tests
Mock fetch Gemini/gateway/siteverify, mock KV/AI. Cover: chưa có key → FLUX; Gemini 429 → FLUX; cookie sai → 401; ảnh cached không cần cookie; key không lọt vào response/log.
