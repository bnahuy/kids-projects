# Mô hình 3D

Bé gõ (hoặc nói) mô tả bài tập mô hình 3D, ví dụ "Vẻ đẹp trong cuộc sống", web trả về hai mẫu: **Dễ** (thẻ phẳng đứng, 1 trang A4) và **Khó** (khối gấp 3D, 2-3 trang A4), kèm thời gian, đồ cần chuẩn bị và các bước làm. Trang in đúng kích thước thật (mm).

Địa chỉ: https://mo-hinh-3d.bnahuy.workers.dev

## Kiến trúc

- 1 Cloudflare Worker + Static Assets (`public/`), không framework, không build step.
- `POST /api/plan`: Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`, đổi qua biến `AI_MODEL`) chuyển mô tả thành "scene plan" JSON, có cache. Lỗi/hết quota/quá 8 giây thì dùng bộ so khớp từ khoá `public/js/planner.js` (chạy được hoàn toàn ở trình duyệt).
- Toàn bộ phần vẽ SVG, xếp trang A4, thời gian, vật liệu nằm ở client: `public/js/parts/*`, `layout.js`, `variants.js`.

## Hình AI (FLUX)

Xem `SPEC-FLUX.md`. `GET /api/img/sticker` và `GET /api/img/preview` dùng `@cf/black-forest-labs/flux-2-klein-4b`, cache vĩnh viễn trong KV (binding `IMAGES`), tối đa 70 ảnh mới/ngày, 20 ảnh mới/giờ/IP; hết quota (lỗi 4006) trả 429 và trang tự dùng hình SVG. Client (`public/js/sticker.js`) tạo đường cắt bám viền từ ảnh nền trắng. Test không gọi AI thật (mock AI + KV).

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
