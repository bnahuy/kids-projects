# Học thuộc bài – Spec (Opus)

Web cho bé lớp 4 (VN) học thuộc bài cô giao (kiểu học thuộc lòng). Phụ huynh dán đoạn văn hoặc chụp/tải ảnh trang vở/sách → web biến bài thành bộ học nhớ lâu theo các phương pháp có bằng chứng khoa học: retrieval practice, spaced practice, dual coding, chunking, elaboration, mnemonics.
**100% miễn phí**: Cloudflare Workers (static assets) + Workers AI (free 10k neurons/ngày) + thư viện chạy trên trình duyệt. KHÔNG dùng Gemini/OpenAI.

## Kiến trúc
- `apps/hoc-thuoc-bai/` trong monorepo `kids-projects` (cạnh mo-hinh-3d đã bị xoá khỏi Cloudflare; KHÔNG đụng code mo-hinh-3d). Vanilla JS ES modules, không build step. Worker name `hoc-thuoc-bai` → https://hoc-thuoc-bai.bnahuy.workers.dev
- `wrangler.jsonc`: main `src/worker.js`, assets `./public`, `ai` binding `AI`, KV `CACHE` (id sẽ điền sau – để placeholder `"TODO_KV_ID"`, Opus điền), vars `AI_MODEL="@cf/google/gemma-4-26b-a4b-it"`, `AI_MODEL_FALLBACK="@cf/aisingapore/gemma-sea-lion-v4-27b-it"`, `VISION_MODEL="@cf/google/gemma-4-26b-a4b-it"`, `DAILY_CAP="120"` (số bài mới/ngày), `TURNSTILE_SITEKEY` (điền sau). Secret `TURNSTILE_SECRET` (Opus set).
- **Đọc ảnh (OCR)**: mặc định chạy **Tesseract.js trên trình duyệt** (CDN jsdelivr, ngôn ngữ `vie`) → miễn phí, không tốn neurons. Có tiền xử lý canvas (grayscale, tăng tương phản, xoay theo EXIF, resize ≤ 2000px). Hiện ô văn bản đã đọc cho phụ huynh SỬA trước khi tạo bài. Nút phụ "🤖 Đọc bằng AI (chữ viết tay/ảnh mờ)" → `POST /api/ocr` gửi ảnh (≤ 1.5MB JPEG) cho `VISION_MODEL`, trả text.
- **Phân tích bài**: `POST /api/lesson {text}` (≤ 4000 ký tự) → Workers AI → JSON theo schema dưới (ép JSON bằng `response_format: {type:"json_schema", ...}` nếu model hỗ trợ, else prompt + parse an toàn). Validate, sửa thiếu sót, nếu model chính lỗi/JSON hỏng → thử `AI_MODEL_FALLBACK` một lần. Timeout 25s.
- Cache KV theo sha256(text chuẩn hoá) 90 ngày → cùng bài không tốn lượt. Bộ đếm ngày `quota:<yyyy-mm-dd>`, 429 khi vượt `DAILY_CAP`; lỗi Workers AI 4006 → 429 thân thiện.
- Chống lạm dụng: Turnstile (lazy, khi bấm "Tạo bài học") + cookie phiên HMAC 2h (tái dùng cách làm của apps/mo-hinh-3d/src/session.js – copy & rút gọn), kiểm tra Origin, rate limit 10 bài/giờ/IP. Thiếu secret → bỏ qua (local dev).
- `GET /api/usage` → `{used, cap}` hiển thị chip nhỏ.

## Lesson JSON (prompt tiếng Việt, yêu cầu: CHỈ dùng thông tin có trong bài, không bịa; ngôn ngữ cho bé 9–10 tuổi)
```json
{
 "title": "…", "subject": "Khoa học|Lịch sử|Địa lí|Tiếng Việt|Đạo đức|Khác", "emoji": "🌱",
 "summary": "1–2 câu siêu ngắn",
 "keyIdeas": [{"emoji":"💧","title":"≤6 từ","detail":"≤20 từ","keywords":["…"]}],        // 3–6 ý, dùng cho infographic
 "mindmap": {"root":"…","children":[{"text":"…","emoji":"…","children":[{"text":"…"}]}]}, // ≤3 tầng
 "chunks": ["đoạn nhỏ 1 (≤ 2 câu, giữ NGUYÊN văn bài)", "…"],                              // chia nguyên văn để học thuộc
 "flashcards": [{"q":"…?","a":"…"}],                                                       // 5–10 thẻ
 "quiz": [{"q":"…","choices":["…","…","…"],"answer":0,"explain":"…"}],                     // 4–8 câu
 "cloze": [{"sentence":"câu nguyên văn với ___","answer":"từ bị ẩn"}],                     // 4–8 câu
 "mnemonic": {"type":"acrostic|rhyme|story","text":"…","explain":"…"},                     // mẹo nhớ, chỉ dựa trên bài
 "selfCheck": ["câu hỏi 'Tại sao…?' để bé tự giải thích"]                                  // elaboration 2–3 câu
}
```
Server phải tự kiểm `chunks` ghép lại ≈ văn bản gốc (nếu model tự viết lại → tự chia lại câu từ text gốc bằng code: tách câu theo . ! ? ; và xuống dòng, gộp ≤ 2 câu/chunk). Nguyên văn quan trọng vì bé phải thuộc đúng bài.

## Giao diện (tiếng Việt, font to, màu tươi, mobile-first, emoji, cho bé lớp 4 tự dùng)
1. **Trang nhập**: 2 tab "📷 Chụp/Tải ảnh" (nhiều ảnh → ghép text) và "📝 Dán chữ". Ô xem/sửa văn bản. Nút "✨ Tạo bài học". Mục "📚 Bài của con" (lưu localStorage) + badge "🔔 Hôm nay cần ôn: n bài".
2. **Trang bài học** – thanh 5 bước (bé làm theo thứ tự, mỗi bước có hướng dẫn 1 câu vì sao):
   - **① Hiểu bài – Infographic**: thẻ lớn tiêu đề + emoji + summary; lưới keyIdeas dạng thẻ màu (emoji to, tiêu đề, chi tiết, từ khoá tô đậm). Nút "🖨 In/ Lưu ảnh infographic" (in CSS khổ A4 ngang đẹp; "Lưu ảnh" dùng html-to-image qua CDN nếu ổn, không thì chỉ in).
   - **② Sơ đồ tư duy**: render `mindmap` bằng **markmap** (markmap-lib + markmap-view qua jsdelivr) – nhánh màu, emoji; fallback danh sách lồng nhau nếu CDN lỗi. Có in.
   - **③ Học thuộc lòng (chữ ẩn dần)**: theo từng chunk. Mức 0: đầy đủ + nút 🔊 đọc mẫu (Web Speech `vi-VN`, tốc độ chậm 0.85). Mức 1: ẩn ~30% từ (ưu tiên từ khoá, ô gạch, chạm để hé). Mức 2: ẩn ~60%. Mức 3: chỉ còn chữ cái đầu mỗi từ ("C c b h…"). Mức 4: trống hoàn toàn – bé đọc to rồi bấm "Xem lại" để tự chấm (Đúng hết / Sai vài chỗ). Lên mức khi tự chấm đúng; xong mọi chunk → ghép 2 chunk → cả bài (chunking → nối). Tuỳ chọn 🎤 bé đọc, nhận giọng `vi-VN` (Web Speech Recognition nếu có) so khớp từ, tô xanh/đỏ – ẩn nếu trình duyệt không hỗ trợ.
   - **④ Tự kiểm tra (retrieval practice)**: trộn (interleave) flashcards (lật thẻ, tự chấm 😀/😐/😟), cloze (gõ từ hoặc chọn từ trong 3 gợi ý), quiz trắc nghiệm có giải thích. Sao ⭐ và lời khen; câu sai quay lại cuối lượt.
   - **⑤ Mẹo nhớ & Tự giải thích**: mnemonic (câu vần/ chữ đầu) to, đẹp; selfCheck "Con thử giải thích cho bố mẹ nghe: …".
3. **Ôn cách quãng**: mỗi bài lưu localStorage `{id, title, createdAt, reviews:[…], box}` theo hộp Leitner: ôn lại sau 1, 3, 7, 14, 30 ngày; buổi ôn = ④ Tự kiểm tra + ③ mức 4; làm tốt → lên hộp, kém → về hộp 1. Trang chủ hiện "Hôm nay cần ôn". Không cần đăng nhập. Nút "📤 Xuất/📥 Nhập" JSON để chuyển máy.
4. **Góc phụ huynh** (collapse): giải thích ngắn 5 phương pháp và vì sao hiệu quả (retrieval practice, ôn cách quãng, dual coding, chia nhỏ, tự giải thích), mẹo: học 10–15 phút/lần, ôn trước khi ngủ.
- Không thu thập dữ liệu cá nhân; ảnh không lưu trên server.

## DevOps
- `package.json` (wrangler devDep), scripts dev/deploy/test (`node --test "tests/*.test.js"`).
- `.github/workflows/hoc-thuoc-bai.yml`: CI only (paths `apps/hoc-thuoc-bai/**`): npm ci, test, `wrangler deploy --dry-run`. Deploy do Cloudflare Workers Builds (Opus cấu hình).
- README app (tiếng Việt). Cập nhật README gốc liệt kê app.
- Tests: validate/sửa lesson JSON, chunker nguyên văn, cloze masking theo mức (tỷ lệ ẩn, chữ cái đầu tiếng Việt có dấu đúng), Leitner scheduler, quota/rate limit/4006 → 429, session. Mock AI. Không gọi AI thật (quota hôm nay đã hết tới 07:00 VN).
