# Mô hình 3D

Bé gõ (hoặc nói) mô tả bài tập mô hình 3D, ví dụ "Vẻ đẹp trong cuộc sống", web trả về hai mẫu: **Dễ** (thẻ phẳng đứng, 1 trang A4) và **Khó** (khối gấp 3D, 2-3 trang A4), kèm thời gian, đồ cần chuẩn bị và các bước làm. Trang in đúng kích thước thật (mm).

Địa chỉ: https://mo-hinh-3d.bnahuy.workers.dev

## Kiến trúc

- 1 Cloudflare Worker + Static Assets (`public/`), không framework, không build step.
- `POST /api/plan`: Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`, đổi qua biến `AI_MODEL`) chuyển mô tả thành "scene plan" JSON, có cache. Lỗi/hết quota/quá 8 giây thì dùng bộ so khớp từ khoá `public/js/planner.js` (chạy được hoàn toàn ở trình duyệt).
- Toàn bộ phần vẽ SVG, xếp trang A4, thời gian, vật liệu nằm ở client: `public/js/parts/*`, `layout.js`, `variants.js`.

## Hình AI (FLUX)

Xem `SPEC-FLUX.md`. `GET /api/img/sticker` và `GET /api/img/preview` dùng `@cf/black-forest-labs/flux-2-klein-4b`, cache vĩnh viễn trong KV (binding `IMAGES`), tối đa 70 ảnh mới/ngày, 20 ảnh mới/giờ/IP; hết quota (lỗi 4006) trả 429 và trang tự dùng hình SVG. Client (`public/js/sticker.js`) tạo đường cắt bám viền từ ảnh nền trắng. Test không gọi AI thật (mock AI + KV).

## Gemini (Nano Banana) và chống lạm dụng

Xem `SPEC-GEMINI.md`. Thứ tự vẽ: Gemini (nếu có `GEMINI_API_KEY`) -> FLUX -> hình SVG vẽ sẵn (API trả 429). Gemini gọi qua AI Gateway `mo-hinh-3d`, lỗi 5xx/mạng thì gọi thẳng Google một lần. Ảnh cache trong KV theo provider (`stk:v2:<provider>:...`, `pre:v2:<provider>:...`; ảnh FLUX cũ khoá v1 vẫn đọc được). Cap/ngày: `GEMINI_DAILY_CAP` (40), `FLUX_DAILY_CAP` (70); thêm 20 ảnh mới/giờ/IP và 12 ảnh mới/phiên.

Chỉ khi phải gọi AI mới thì `/api/plan` và `/api/img/*` mới yêu cầu cookie phiên `mh3d_s` (Turnstile -> `POST /api/session`, HMAC, 2 giờ) và Origin/Referer cùng domain; ảnh đã cache phục vụ tự do. Không có `TURNSTILE_SECRET` (chạy local) thì bỏ qua các kiểm tra này. Nếu script Turnstile bị chặn, trang vẫn chạy với ảnh đã cache và hình vẽ sẵn, kèm một dòng thông báo.

### Bật Gemini

1. Lấy key ở https://aistudio.google.com/apikey.
2. Giới hạn key chỉ cho **Generative Language API**, và đặt budget alert trong Google Cloud.
3. Cloudflare Worker `mo-hinh-3d` -> Settings -> Variables and Secrets -> Add -> Type **Secret** -> tên `GEMINI_API_KEY`, dán key.
4. Không commit key. Chạy local thì đặt trong `.dev.vars` (đã có trong `.gitignore`), ví dụ `GEMINI_API_KEY=...`.

Chưa có key thì app chạy bình thường bằng FLUX.

## Chạy local

```bash
npm install
npm test
npm run dev        # wrangler dev; Workers AI cần đăng nhập Cloudflare, không có thì tự dùng fallback
```

Hoặc chỉ xem giao diện: `npx http-server public` (không có API, dùng fallback từ khoá).

## Deploy

Deploy do **Cloudflare Workers Builds** (Git integration), không dùng GitHub Actions:

1. Cloudflare dashboard -> Workers & Pages -> Create -> Import a repository -> chọn repo.
2. **Root directory**: `apps/mo-hinh-3d`; **Deploy command**: `npx wrangler deploy`.
3. Mỗi lần push `main` Cloudflare tự build và deploy. Binding `AI` đã khai báo trong `wrangler.jsonc`, không cần secret nào.

Workflow `.github/workflows/mo-hinh-3d.yml` chỉ là CI: `npm test` và `npx wrangler deploy --dry-run`; không có secret Cloudflare trong GitHub.

Deploy tay (tuỳ chọn): `npx wrangler login && npm run deploy`.

## In đúng tỉ lệ

Khi in chọn **Tỉ lệ 100% / Actual size**, tắt "Fit to page". Giấy A4, lề 0 hoặc mặc định.

## Giấy phép

MIT (xem LICENSE ở thư mục gốc).
