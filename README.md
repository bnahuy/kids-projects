# kids-projects

Các ứng dụng web nhỏ, miễn phí, mã nguồn mở (MIT) giúp phụ huynh và các bé tiểu học làm bài tập thủ công.

## Cấu trúc monorepo

```
kids-projects/
├── apps/
│   ├── mo-hinh-3d/      # Tạo mẫu cắt dán mô hình 3D (Cloudflare Worker)
│   └── hoc-thuoc-bai/   # Biến bài cô giao thành bộ học thuộc lòng (Cloudflare Worker)
├── .github/workflows/   # CI cho từng app (chỉ chạy khi app đó thay đổi)
└── LICENSE
```

Mỗi app nằm độc lập trong `apps/<tên-app>/` với `package.json`, `wrangler.jsonc` và test riêng.

## Ứng dụng

| App | Mô tả | Địa chỉ |
|---|---|---|
| [mo-hinh-3d](apps/mo-hinh-3d) | Bé mô tả bài tập, web tạo mẫu cắt dán A4 (Dễ / Khó) | https://mo-hinh-3d.bnahuy.workers.dev |
| [hoc-thuoc-bai](apps/hoc-thuoc-bai) | Dán/chụp bài cô giao → bộ học thuộc 5 bước, ôn cách quãng | https://hoc-thuoc-bai.bnahuy.workers.dev |

## Thêm app mới

1. Tạo thư mục `apps/<ten-app>/` (copy `mo-hinh-3d` làm khung), đặt `name` trong `wrangler.jsonc` và `package.json`.
2. Thêm workflow `.github/workflows/<ten-app>.yml` với `paths: apps/<ten-app>/**` (copy từ `mo-hinh-3d.yml`, đổi đường dẫn).
3. Trên Cloudflare: Workers & Pages -> Create -> Import a repository, chọn repo này, đặt **Root directory** = `apps/<ten-app>`, deploy command `npx wrangler deploy`.
4. Thêm một dòng vào bảng ứng dụng ở trên.

## Giấy phép

MIT, xem [LICENSE](LICENSE).
