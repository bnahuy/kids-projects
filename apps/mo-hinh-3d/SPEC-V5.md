# Spec v5 – Bộ đếm lượt, Mẫu có sẵn, tối ưu prompt/chi phí

## 1. Hiển thị lượt đã dùng trong ngày
- `GET /api/usage` (public, không cần session, cache 30s): `{day, gemini:{used,cap}, flux:{used,cap}, resetAt}` đọc từ KV `quota:<provider>:<day>` (day theo UTC như hiện tại; `resetAt` = 00:00 UTC kế tiếp, client hiển thị giờ VN = 07:00).
- UI: chip nhỏ cố định góc dưới (thay chỗ "Hình vẽ bởi …"): "🎨 Hôm nay: 11/16 hình AI · làm mới lúc 7:00". Màu: xanh <70%, cam <100%, đỏ =100% ("Hết lượt hôm nay, dùng mẫu có sẵn nhé"). Cập nhật sau mỗi lần ảnh mới về (header `x-quota-used` trong response ảnh mới).

## 2. "Mẫu có sẵn" (gallery chủ đề đã tạo)
- Khi một plan có ít nhất 1 ảnh AI được lưu (preview hoặc sheet), ghi KV `gallery:v1:<planSha>` value = JSON `{title, plan, createdAt, has:{previewEasy,previewHard,sheetEasy1,sheetHard1,sheetHard2}}`, metadata `{title, createdAt}` (để list không cần get từng key). Cập nhật `has` khi có thêm ảnh.
- `GET /api/gallery` (public, cache 60s): list prefix `gallery:v1:` → `[{id, title, createdAt, has}]`, mới nhất trước, tối đa 60. `GET /api/gallery/<id>` → plan đầy đủ.
- Trang chủ: mục "📚 Mẫu có sẵn (không tốn lượt)" dưới các chip ví dụ: lưới thẻ (ảnh preview easy thumbnail qua `/api/img/preview?...` — đã cache nên miễn phí, `loading=lazy`) + tiêu đề + nhãn "Có trang in" nếu has.sheetEasy1. Bấm → mở thẳng kết quả của plan đó (không gọi /api/plan, không Turnstile).
- Khi bé gõ mô tả: nếu tiêu đề sau `cleanTitle` khớp (không dấu, lowercase) với một mục gallery → gợi ý "Đã có mẫu sẵn: <title> — dùng luôn (miễn phí)?" (nút Dùng mẫu có sẵn / Tạo mới).
- Ảnh trong gallery phục vụ không cần session (đã đúng vì cache hit không cần cookie).
- Thêm nút nhỏ "Ẩn mẫu này" CHỈ khi URL có `?admin=1` VÀ header session hợp lệ? → KHÔNG làm (giữ đơn giản). 

## 3. Tối ưu chi phí / token
Sự thật: chi phí chủ yếu nằm ở ẢNH ĐẦU RA (giá cố định/ảnh); token chữ của prompt chỉ ~1% chi phí. Ảnh tham chiếu đầu vào ~1.100 token/ảnh. Vì vậy:
- **Rút gọn prompt** (giữ ý, bỏ lặp): mục tiêu sheetPrompt ≤ 900 ký tự, previewPrompt ≤ 350 ký tự, sticker ≤ 250 ký tự. Viết dạng danh sách gạch đầu dòng ngắn, không câu giải thích.
- **Bỏ ảnh tham chiếu style-ref khi vẽ sheet** (chỉ gửi teacher-sheet-ref-sm.jpg; thêm 4–6 từ mô tả phong cách thay thế). Nén teacher-sheet-ref-sm.jpg xuống ≤ 640px cạnh dài, JPEG q=70.
- **Lazy**: chỉ tạo preview khi thẻ Dễ/Khó hiện trên màn hình (IntersectionObserver); thẻ Khó chưa cuộn tới thì chưa tạo. Sheet chỉ tạo khi bấm "In mẫu" (giữ nguyên). Hard trang 2 chỉ tạo khi trang 1 xong và người dùng cuộn tới/bấm "Vẽ trang 2".
- LLM planner vẫn dùng Workers AI miễn phí (giữ).
- Sửa nội dung sheetPrompt theo lỗi thấy ở ảnh thật: đế phải màu xanh cỏ có con đường nâu (nếu ground=grass) / xanh biển (sea)…; MỌI chi tiết đứng (kể cả nhà ở mẫu Dễ) có tab "Gấp đế"; biển tên chỉ vẽ ĐÚNG 1 lần, chỉ có title + "Lớp: ......" (không thêm "Môn…" hay chữ khác); không vẽ thêm chi tiết ngoài danh sách.
- Bump cache key sheet lên `sheet:v2` (prompt đổi). Giữ ảnh v1 cũ đọc được làm fallback? → Không, v2 mới; nhưng gallery v1 vẫn trỏ preview cũ (preview key không đổi).

## Tests
usage endpoint, gallery ghi/list/get, prompt length limits (assert độ dài), sheetPrompt chứa "exactly once"/green base rule, lazy không gọi khi không visible (unit cho helper). Không gọi AI thật.
