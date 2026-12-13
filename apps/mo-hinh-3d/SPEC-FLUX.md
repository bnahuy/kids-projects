# Spec v2 – Hình minh hoạ bằng FLUX (Workers AI)

Mục tiêu: thay hình SVG "xấu" bằng hình AI dễ thương kiểu sách tranh thiếu nhi (xem `docs/style-ref.png`: mẹ & bé tưới hoa, chibi, nét mảnh, màu phẳng pastel, nền trắng), **nhưng** phần hình học cắt/gấp, tab "Gấp đế", chữ tiếng Việt vẫn do code vẽ (FLUX không viết được tiếng Việt và vẽ net sai).

## Model & ngân sách (rất quan trọng)
- Chỉ dùng `@cf/black-forest-labs/flux-2-klein-4b` (multipart: prompt, width, height, seed). KHÔNG dùng flux-2-dev / klein-9b (quá đắt).
- Free 10.000 neurons/ngày, reset 00:00 UTC. Nếu lỗi `4006` (hết quota) → trả 429 cho client và client dùng SVG hiện tại, hiện dòng nhỏ "Hôm nay hết lượt vẽ hình AI, con dùng hình vẽ sẵn nhé".
- Sticker 512×512 (rẻ, đủ để in khổ ~6–8cm). Ảnh xem trước mô hình 768×512.
- **Cache vĩnh viễn trong KV** (binding `IMAGES`, namespace id `8cf887c99fae4c93bb1af9c7a162ace6`): key `stk:v1:<type>:<slug(label)>:<variant>` và `pre:v1:<sha(plan normalized)>:<easy|hard>`. Cùng nhân vật dùng lại cho mọi chủ đề → càng dùng càng ít tốn.
- Giới hạn: tối đa 6 ảnh MỚI mỗi request; đếm lượt/ngày trong KV (`quota:<yyyy-mm-dd>`), dừng ở 70 ảnh mới/ngày (chừa cho LLM planner). Rate limit nhẹ theo IP (KV, 20 req/giờ).

## API
- `GET /api/img/sticker?type=person&label=Mẹ&variant=adult` → PNG (từ KV hoặc tạo mới). Header `cache-control: public, max-age=31536000, immutable`.
- `GET /api/img/preview?plan=<base64url json>&level=easy|hard` → PNG ảnh chụp mô hình giấy hoàn chỉnh trên bàn học.
- Prompt builder ở `src/prompts.js` (có unit test):
  - STYLE = "cute kawaii children's picture book clip art, flat colors, simple rounded shapes, chibi proportions (big round head, small body), tiny dot eyes, rosy cheeks, happy smile, clean thin dark brown outline, soft pastel palette, minimal shading, centered, full body, isolated on pure white background, no text, no border, no shadow"
  - Mô tả chủ thể theo type/label/variant, nhân vật người Việt (tóc đen), trẻ em vui vẻ; người lớn trẻ trung (young mom/dad), không già.
  - Preview: "photo of a cute children's paper craft 3D diorama on a classroom wooden desk, made by a 4th grader, … <items>…, bright natural light" (không chữ).
  - Map label tiếng Việt → tiếng Anh bằng bảng từ điển nhỏ + fallback dùng chính label.

## Ghép vào trang A4 (client)
- Sticker là PNG nền trắng. Client tạo **đường cắt bám viền**: vẽ ảnh lên canvas, ngưỡng pixel không-trắng → mask, dilate ~3mm (offset viền trắng như sticker), lấy contour → path SVG nét liền cắt. Nếu lỗi → khung bo tròn như cũ.
- Thêm tab "Gấp đế" dưới chân (nét đứt gấp) như hình mẫu GV.
- Nhà/mái/núi (net 3D) vẫn là code: tô màu đẹp hơn (màu phẳng pastel, cửa sổ/cửa vẽ kiểu tay), có thể dán sticker cửa/hoa trang trí lên mặt tường.
- Chế độ "In nét để tô": chuyển sticker sang line-art bằng canvas (edge detect đơn giản / threshold) – chấp nhận gần đúng.
- Preview kết quả trên web: dùng ảnh FLUX preview; khi đang tải hiện SVG preview cũ + shimmer.
- Lazy-load: trang hiện kết quả SVG ngay, ảnh AI thay vào khi về (từng cái một, không chặn UI).

## Khác
- Cập nhật `wrangler.jsonc` thêm `kv_namespaces`.
- Tests: prompts, quota/cache logic với mock AI + mock KV, lỗi 4006 → 429.
- KHÔNG gọi AI thật trong test/CI. Quota hôm nay đã hết, không thử thật được tới 07:00 giờ VN.
