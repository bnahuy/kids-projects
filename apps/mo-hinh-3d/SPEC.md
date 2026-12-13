# Mô hình 3D – Spec (viết bởi Opus, để agent code theo)

## Mục tiêu
Web cho học sinh tiểu học (VN): bé gõ/nói mô tả bài tập mô hình 3D (vd "Vẻ đẹp trong cuộc sống", "Vòng tuần hoàn của nước") → web trả **2 mẫu**: **Dễ ⭐** và **Khó ⭐⭐⭐**, mỗi mẫu có:
- Ảnh xem trước mô hình hoàn chỉnh (SVG minh hoạ, nhìn nghiêng kiểu diorama).
- Trang in A4 (1–3 trang) gồm các chi tiết để cắt / gấp / dán / tô màu, đúng kích thước thật (mm). Ký hiệu: nét liền = cắt, nét đứt = gấp, vùng gạch chéo = bôi keo. Có tùy chọn "In màu" hoặc "In nét để con tự tô".
- Thời gian ước lượng (phút), danh sách đồ cần chuẩn bị (checkbox), các bước làm đánh số, câu chữ đơn giản + emoji.

## Kiến trúc (100% miễn phí)
- 1 Cloudflare Worker + Static Assets (`public/`). Không framework, vanilla HTML/CSS/JS (ES modules), không build step.
- `POST /api/plan` → Worker gọi **Workers AI** (binding `AI`, model `@cf/meta/llama-3.1-8b-instruct-fast`, có thể đổi qua env `AI_MODEL`) để chuyển mô tả → JSON "scene plan". Prompt tiếng Việt, ép trả JSON đúng schema; validate + lọc type không hợp lệ. Cache kết quả bằng Cache API theo hash mô tả đã chuẩn hoá. Giới hạn input 300 ký tự.
- **Fallback bắt buộc**: `public/js/planner.js` có bộ so khớp từ khoá tiếng Việt (có/không dấu) → scene plan. Dùng khi AI lỗi/hết quota/timeout 8s, và chạy được hoàn toàn ở client. Các chủ đề mẫu sẵn (preset): vẻ đẹp cuộc sống/gia đình, vòng tuần hoàn của nước, trường học, giao thông an toàn, đáy biển, nông thôn/làng quê, thành phố, rừng & động vật, hệ mặt trời.
- Render toàn bộ ở client: `public/js/parts/*.js` – thư viện chi tiết SVG tham số hoá; `public/js/layout.js` – xếp chi tiết vào trang A4 (bin-packing đơn giản theo hàng); `public/js/variants.js` – từ scene plan sinh mẫu Dễ/Khó + vật liệu + thời gian + các bước.

## Scene plan schema
```json
{ "title": "Vẻ đẹp trong cuộc sống", "style": "board|diorama", "ground": "grass|water|sand|snow|road|space|sea",
  "sky": "day|rain|night|none",
  "items": [ {"type":"house","label":"Ngôi nhà","color":"#f7d34a"}, {"type":"tree","count":2}, {"type":"person","label":"Mẹ","variant":"adult"}, {"type":"person","label":"Bé","variant":"child"}, {"type":"flower"} ],
  "captions": ["Bốc hơi","Ngưng tụ","Mưa"] }
```
Type hợp lệ: house, school, tree, flower, person, animal(variant cat|dog|bird|fish|chicken), mountain, river, lake, cloud, sun, moon, raindrop, rain, arrow, sign, car, bus, boat, traffic_light, road, fence, bush, planet, star, coral, seaweed, custom.
Type không có trong thư viện → `custom`: thẻ đứng có khung trống + nhãn "Con tự vẽ: …".
Luôn tự thêm `sign` (biển tên có title + "Lớp …" để trống cho bé ghi) và đế.

## Dễ vs Khó
| | Dễ ⭐ | Khó ⭐⭐⭐ |
|---|---|---|
| Kiểu chi tiết | Thẻ phẳng đứng (cut-out + chân gấp), như hình mẫu của GV | Khối gấp 3D: nhà = hộp + mái (net), núi = kim tự tháp, cây = 2 mảnh cài rãnh chữ thập, mây = bông gòn, sông = dải giấy cong |
| Số chi tiết | ≤ 6, gộp bớt | đầy đủ, có thêm chi tiết trang trí |
| Trang in | 1 A4 | 2–3 A4 |
| Đế | 1 tờ A4 làm đế dán lên bìa cứng | đế + phông nền (diorama hộp giày nếu style=diorama hoặc sky=rain) |
| Thời gian | ước lượng = tổng điểm chi tiết (vd thẻ phẳng 5', khối 3D 12–15', tô màu +30%) → làm tròn 5' | như vậy |

Vật liệu tính từ chi tiết: giấy A4 (số tờ), bìa cứng/hộp giày, kéo, hồ dán/keo sữa, bút chì màu/bút sáp, thước kẻ, que kem (cây, biển tên), bông gòn (mây), đất nặn (giữ đứng), băng keo trong. Luôn có nhắc an toàn: "Nhờ bố mẹ giúp khi dùng kéo/dao rọc giấy".

## Thư viện chi tiết (parts)
Mỗi part export `{ id, name, flat(opts) -> {w,h,svg}, net(opts) -> [{w,h,svg}], preview(opts) -> svg nhỏ, cost: {flatMin, netMin}, needs: [...] }`. Kích thước mm. Nét cắt `stroke #222 1.2px`, nét gấp `stroke-dasharray 4 3`, tab keo màu trắng + gạch chéo + chữ "Dán keo". Phong cách hình: dễ thương, nét tròn, màu pastel giống hình mẫu; chế độ "in nét" = fill trắng giữ đường viền.
Chân đứng của thẻ phẳng: tab gấp ở đáy ghi "Gấp đế".

## UI (tiếng Việt, cho bé 8–10 tuổi)
- Font to (Baloo 2 / Nunito từ Google Fonts, fallback system), nút to, màu tươi, nhiều emoji, mobile-first nhưng đẹp trên desktop.
- Màn 1: "Con muốn làm mô hình gì? 🏠🌳" + ô nhập lớn + nút 🎤 (Web Speech API `vi-VN`, ẩn nếu không hỗ trợ) + chip ví dụ bấm là điền + nút "✨ Tạo mẫu cho con".
- Màn kết quả: 2 thẻ cạnh nhau (xếp dọc trên mobile) Dễ / Khó: preview, ⏱ thời gian, 🧺 đồ cần chuẩn bị (checkbox), 📋 các bước, nút "🖨️ In mẫu" (mở chế độ in chỉ trang A4 của mẫu đó) và toggle "In màu / In nét để tô".
- In: CSS `@page { size: A4; margin: 0 }`, mỗi trang là `<section class="sheet">` 210×297mm có header tiêu đề + chú thích ký hiệu, như hình mẫu GV.
- Góc phụ huynh nhỏ (collapse): giải thích cách dùng, in đúng tỉ lệ 100% (không "fit to page").
- Không lưu dữ liệu cá nhân. Không cần đăng nhập.

## Repo / DevOps
- Monorepo `kids-projects`, app nằm ở `apps/mo-hinh-3d/` (sau này thêm app khác cùng cấp).
- `apps/mo-hinh-3d/wrangler.jsonc`: name `mo-hinh-3d`, main `src/worker.js`, compatibility_date gần đây, `assets: { directory: "./public", binding: "ASSETS" }`, `ai: { binding: "AI" }`, `observability.enabled: true`.
- `package.json` (devDeps: wrangler), scripts: `dev`, `deploy`, `test` (`node --test`).
- Tests: `tests/*.test.js` với node:test — planner fallback cho các preset, variants sinh đúng Dễ ≤1 trang & Khó ≥2 trang, mọi part render SVG hợp lệ, layout không tràn A4.
- `.github/workflows/mo-hinh-3d.yml`: trigger push main + PR với `paths: apps/mo-hinh-3d/**` + workflow_dispatch. Job `test` (node 22, npm ci, npm test, `npx wrangler deploy --dry-run`). Job `deploy` (chỉ push main, needs test) dùng `cloudflare/wrangler-action@v3` với `workingDirectory: apps/mo-hinh-3d`, secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- README gốc (tiếng Việt): cấu trúc monorepo, cách thêm app mới. README app: cách chạy local, secret cần tạo (token template "Edit Cloudflare Workers" + quyền Workers AI Read), cách deploy.
- `.gitignore`, `.editorconfig`.
