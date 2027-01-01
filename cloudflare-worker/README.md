# Brand AI Gateway — Cloudflare Worker Proxy (`brand-ai-gateway`)

Worker dùng chung cung cấp Trợ lý AI Mini theo ngữ cảnh cho **toàn bộ hệ sinh thái `*.brand.io.vn`** (`mindset`, `anatomy`, `breathe`, `skyair`...) và chạy HTTPS 24/7 trên cả desktop lẫn iPhone mà không cần bật máy Mac.

- **URL đang hoạt động:** `https://brand-ai-gateway.brand-io-vn.workers.dev`
- **File nguồn:** `cloudflare-worker/opencode-proxy.js`
- **Endpoints:**
  - `GET /widget/ai-mini.js` — Widget nhúng 1 dòng cho mọi web `*.brand.io.vn` (tự nhận diện ngữ cảnh `mindset`, `breathe`, `skyair`, `anatomy`...)
  - `GET /api/health` — Trạng thái Worker, model & `capabilities: ["ask", "generate", "compose"]`
  - `POST /api/ask` — Hỏi đáp ngắn gọn theo ngữ cảnh trang hiện tại
  - `POST /api/generate` — Bóc tách mục tiêu (`topic`, `context`) thành trọn bộ Mindset OS 5 lớp chuẩn JSON (dùng cho AI Studio trên `mindset.brand.io.vn`)
  - `POST /api/compose` — Đạo diễn nội dung từ prompt tự do (`prompt`, `topic`, `target`, `tone`) trả bài viết Markdown có bảng, flashcards, Mindset OS 5 lớp và meta SEO (dùng cho AI Dashboard)
  - `OPTIONS /api/ask`, `/api/generate`, `/api/compose` — CORS preflight
- **CORS allowlist:** `https://brand.io.vn`, `https://*.brand.io.vn`, `https://duongquochoang56789.github.io`, `http(s)://127.0.0.1(:port)`, `http(s)://localhost(:port)`
- **Rate limit:** 25 câu hỏi / phút / IP
- **Bộ khóa model:** chỉ cho phép duy nhất `deepseek-v4.1-flash`; chặn cứng `deepseek-v4.1-flash-fast` và `deepseek-v4-pro`.

## Nạp Secret `OPENCODE_API_KEY` (1 lệnh — không in ra màn hình)

Mở trực tiếp Cloudflare Dashboard:
`https://dash.cloudflare.com/9fc98e6a353eae25213aa40e05d00817/workers/services/view/brand-ai-gateway/production/settings`

Hoặc chạy 1 lệnh trong Terminal để tự đẩy secret từ `~/.config/opencode-deepseek.env` vào Cloudflare (ẩn hoàn toàn khỏi log):

```bash
(
  set -a; source ~/.config/opencode-deepseek.env; set +a
  printf "%s" "$OPENCODE_API_KEY" | npx wrangler secret put OPENCODE_API_KEY --name brand-ai-gateway
)
```

Tùy chọn khóa bảo vệ bằng PIN (nếu muốn chặn người lạ gọi API):
```bash
printf "PIN-CUA-ANH" | npx wrangler secret put GATEWAY_PIN --name brand-ai-gateway
```
Sau đó mở web bất kỳ (`https://mindset.brand.io.vn/`) → nút **AI Mini** → biểu tượng bánh răng (⚙) → nhập đúng PIN đó vào ô **Mã PIN Gateway**.

## Kiểm tra nhanh online
```bash
curl -sS -H "Origin: https://mindset.brand.io.vn" \
  https://brand-ai-gateway.brand-io-vn.workers.dev/api/health
```
