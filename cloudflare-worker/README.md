# Cloudflare Worker Proxy — Mindset OS AI Mini

Proxy serverless miễn phí (~65KB/tuần, đủ cho hàng nghìn câu hỏi/tháng) giúp Trợ lý AI Mini hoạt động online tại `https://mindset.brand.io.vn/` (kể cả trên iPhone) mà **không bao giờ nhúng API key vào frontend hay Git**.

## Triển khai 1 lần (2 phút)

```bash
cd /Users/utronarcmake/Desktop/AAA/cloudflare-worker
npx wrangler login
npx wrangler deploy opencode-proxy.js --name mindset-os-proxy
npx wrangler secret put OPENCODE_API_KEY
```

Khi lệnh cuối hỏi giá trị secret, dán giá trị `OPENCODE_API_KEY` từ `~/.config/opencode-deepseek.env` (không bao giờ paste vào chat hay commit).

Tùy chọn thêm 2 biến môi trường (mặc định đã đúng):
- `OPENCODE_API_BASE=https://opencode.ai/inference/go/openai/v1`
- `OPENCODE_SESSION=ses_antigravity_byom_01`

Sau khi deploy, Worker cấp URL dạng `https://mindset-os-proxy.<subdomain>.workers.dev`.
Mở `https://mindset.brand.io.vn/` → bấm nút **AI Mini** → biểu tượng cài đặt (⚙) → dán URL proxy đó và bấm Lưu.

## Bảo mật đã khóa cứng
- Chỉ chấp nhận model `deepseek-v4.1-flash`; từ chối `deepseek-v4.1-flash-fast` và `deepseek-v4-pro`.
- CORS whitelist chỉ cho phép `https://mindset.brand.io.vn`, `https://duongquochoang56789.github.io` và `localhost`/`127.0.0.1`.
- Bắt buộc `User-Agent` trình duyệt (tránh Cloudflare 403/1010) và lọc bỏ hoàn toàn `reasoning_content`.
