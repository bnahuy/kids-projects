# 📚 Học thuộc bài

Web miễn phí giúp bé lớp 4 học thuộc bài cô giao. Phụ huynh dán chữ hoặc chụp/tải ảnh trang vở → web tạo bộ học gồm 5 bước, dựa trên các phương pháp có bằng chứng khoa học (tự trả lời, ôn cách quãng, hình + chữ, chia nhỏ, tự giải thích).

https://hoc-thuoc-bai.bnahuy.workers.dev

## 5 bước
1. **Hiểu bài**: infographic (in A4 ngang / lưu ảnh).
2. **Sơ đồ tư duy**: markmap (có dạng danh sách dự phòng).
3. **Học thuộc lòng**: ẩn chữ dần theo 5 mức, từng đoạn → ghép đoạn → cả bài; đọc mẫu 🔊, đọc to 🎤 (nếu trình duyệt hỗ trợ).
4. **Tự kiểm tra**: thẻ nhớ, điền từ, trắc nghiệm xen kẽ; câu sai quay lại cuối lượt.
5. **Mẹo nhớ & tự giải thích**.

Ôn cách quãng Leitner (1, 3, 7, 14, 30 ngày) lưu trong `localStorage`, có xuất/nhập JSON để chuyển máy. Không đăng nhập, không lưu ảnh trên máy chủ.

## Kiến trúc
- Cloudflare Workers (static assets `public/` + `src/worker.js`), JS thuần ES modules, không build.
- Đọc ảnh: Tesseract.js (`vie`) chạy trên trình duyệt; nút "🤖 Đọc bằng AI" gọi `POST /api/ocr` (`VISION_MODEL`).
- `POST /api/lesson {text}` (≤ 4000 ký tự) → Workers AI (`AI_MODEL`, dự phòng `AI_MODEL_FALLBACK`) → JSON bài học đã kiểm tra/sửa; `chunks` luôn là nguyên văn (nếu model viết lại thì tự chia lại bằng code).
- KV `CACHE`: cache bài 90 ngày theo sha256 văn bản, bộ đếm `quota:<ngày VN>` (429 khi vượt `DAILY_CAP`), rate limit 10 bài/giờ/IP.
- Chống lạm dụng: Turnstile (lazy) + cookie phiên HMAC 2 giờ + kiểm tra Origin. Thiếu `TURNSTILE_SECRET` thì bỏ qua (chạy local).
- `GET /api/usage` → `{used, cap}`.

## Chạy và triển khai
```bash
npm install
npm test
npm run dev                         # cần đăng nhập wrangler; AI chạy remote
npx wrangler kv namespace create CACHE   # điền id vào wrangler.jsonc (thay "TODO_KV_ID")
npx wrangler secret put TURNSTILE_SECRET # tuỳ chọn; điền TURNSTILE_SITEKEY trong vars
npm run deploy
```
CI (`.github/workflows/hoc-thuoc-bai.yml`) chỉ test và `wrangler deploy --dry-run` (thay id KV giả trong CI). Deploy do Cloudflare Workers Builds, Root directory = `apps/hoc-thuoc-bai`.

## Thư viện CDN (nạp khi cần, lỗi thì có dự phòng)
Tesseract.js, markmap (d3 + markmap-lib + markmap-view), html-to-image, Turnstile.

## Số phiên bản và tự tải lại
- Binding `version_metadata` tên `CF_VERSION` trong `wrangler.jsonc`: mỗi lần deploy, số phiên bản (năm.tháng.ngày-giờphút, giờ VN) tự đổi.
- `/__version` trả `{v, id, at}`; `/__v.js` (nạp ở cuối `public/index.html`) hiện số phiên bản và tự tải lại trang khi có bản mới. Đang gõ dở thì chỉ hiện nút Tải lại.
- Trang Quản lý app đọc `/__version` để hiện phiên bản của app này.
