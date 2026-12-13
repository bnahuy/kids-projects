# Spec v4 – Gemini vẽ NGUYÊN trang A4 (thay cho trang ghép bằng code)

Người dùng chê trang A4 ghép bằng code (xấu, không giống ảnh Gemini). Mục tiêu: trang in = ảnh do Gemini vẽ, giống `docs/teacher-sheet-ref.png`.

## Ảnh cần tạo cho mỗi plan
| ảnh | model | ghi chú |
|---|---|---|
| preview easy / hard | `GEMINI_IMAGE_MODEL` (lite) | như hiện tại (đang tốt) |
| sheet easy (1 trang) | `GEMINI_SHEET_MODEL` = `gemini-3.1-flash-image` (Nano Banana 2, chữ & bố cục tốt hơn) | aspect ratio dọc gần A4 (`imageConfig.aspectRatio: "2:3"` nếu API hỗ trợ, thử "3:4" fallback) |
| sheet hard trang 1, trang 2 | `GEMINI_SHEET_MODEL` | trang 1: đế + phông nền + khối gấp (net nhà hộp + mái, núi kim tự tháp…); trang 2: nhân vật/cây/biển tên |

- Route: `GET /api/img/sheet?plan=<b64url>&level=easy|hard&page=1|2` → PNG, cache KV `sheet:v1:gemini:<sha(plan)>:<level>:<page>`. Cùng session/turnstile/quota/rate-limit như sticker. Chỉ Gemini (FLUX không vẽ chữ được) → nếu không có Gemini/quota hết: 429 → client dùng trang code cũ.
- Gửi kèm 2 ảnh tham chiếu (inline_data): `public/assets/teacher-sheet-ref.png` (bố cục trang) + `public/assets/style-ref.png` (phong cách nhân vật). Resize/nén nhỏ (≤ 1024px, JPEG) để rẻ token.
- Quota: thêm `GEMINI_DAILY_CAP` lên "16" (đếm chung mọi ảnh Gemini). Preview & sheet là ưu tiên; client KHÔNG tự gọi sticker lẻ nữa khi có sheet AI.

## Prompt trang (src/prompts.js → `sheetPrompt(plan, level, page)`), tiếng Anh + chữ tiếng Việt in trong ngoặc kép
Nội dung bắt buộc:
- "A printable A4 portrait paper-craft cut-out template sheet for Vietnamese 4th-grade students, same layout style as the first reference image, characters drawn in the cute style of the second reference image."
- Header band vàng nhạt: tiêu đề chính xác `"MẪU CẮT DÁN MÔ HÌNH 3D: <TITLE UPPERCASE>"`, dòng phụ `"Cắt theo nét liền —, Gấp theo nét đứt - - -, Bôi keo dán"`. Nhấn mạnh: render Vietnamese text exactly with correct diacritics; no other text except listed labels.
- Liệt kê các phần đánh số với nhãn tiếng Việt chính xác (từ plan): `"1. ĐẾ MÔ HÌNH"`, mỗi item → `"n. <LABEL UPPERCASE>"`, `"BIỂN TÊN"` (tent sign ghi title + `"Lớp: ......"`), hộp `"Ký hiệu"`.
- Easy: mọi chi tiết là thẻ đứng phẳng, viền trắng bám theo hình (sticker), tab dưới chân ghi `"Gấp đế"`; đế là hình chữ nhật có ô "Vị trí dán …". 1 trang.
- Hard trang 1: đế + phông nền (nếu diorama/có trời) + khối gấp 3D: house = net hộp (4 tường liền có đầu hồi tam giác, tab `"Dán keo"`, nét đứt gấp), mái = net 2 mặt chữ nhật có tab; mountain = net kim tự tháp; xe = net hộp. Trang 2: nhân vật/cây/hoa/con vật dạng thẻ đứng có `"Gấp đế"`, biển tên.
- Màu pastel tươi, nền trắng, nét đen rõ, không bóng đổ, không watermark, mọi chi tiết nằm gọn trong trang có lề ≥ 8mm.
- Item `custom` (không có trong thư viện): vẫn yêu cầu vẽ hình phù hợp với nhãn (Gemini vẽ được), KHÔNG để khung trống "Con tự vẽ".
- Title làm sạch: planner phải sửa lỗi gõ/viết tắt (vd "An toàn giao thôngg ko" → "An toàn giao thông"): bỏ từ thừa "ko/k/hok/nha/đi", ký tự lặp cuối từ (thôngg→thông), dùng title preset nếu khớp preset; LLM prompt cũng yêu cầu trả title sạch.

## Client
- Màn in (`sheet.js`/`app.js`): nếu có ảnh sheet AI → mỗi trang là `<section class="sheet">` chứa `<img>` full trang (object-fit: contain, 210×297mm, margin 0) — không vẽ header/legend bằng code nữa. Đang tải: hiện skeleton "Đang vẽ trang cắt dán… (khoảng 20–40 giây)" + tiến độ; lỗi/429 → dùng trang code cũ (fallback) kèm note nhỏ.
- "In nét để tô": chuyển ảnh sheet sang tranh nét bằng canvas (grayscale → edge/threshold, giữ chữ đậm) — không tốn thêm lượt AI.
- Nút "🔄 Vẽ lại trang này" (chỉ khi còn quota; gọi `&regen=1` → server bỏ qua cache, ghi đè; tính vào quota và cap session).
- Thẻ kết quả: số tờ A4 = 1 (easy) / 2 (hard) theo ảnh AI.

## Sửa lỗi hiện tại (thấy trên ảnh chụp điện thoại của người dùng)
- Trang code fallback: dòng phụ của header ("Mức Khó ⭐⭐⭐ • Trang … Cắt theo nét liền…") bị tràn xuống đè lên nhãn mục trên màn hình hẹp → header phải tự xuống dòng trong khung vàng, không absolute/overflow; nhãn mục nhỏ bị đè nhau ("3. AN TOÀN GIAO… CÂY XANH A") → nhãn tự cắt ellipsis trong bề rộng ô.
- Preview mobile ổn, giữ nguyên.

## Tests
prompts (sheetPrompt chứa đúng title/nhãn, easy vs hard khác nhau), title sanitizer, route sheet (cache, quota, 429 khi không Gemini, regen), không lộ key. Không gọi AI thật.
