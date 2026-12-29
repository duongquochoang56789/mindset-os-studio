# Mindset OS Studio

Ứng dụng web bóc tách bất kỳ mục tiêu, thói quen, kỹ năng hoặc hình mẫu nào thành **toàn bộ thế giới quan suy nghĩ và hành động 5 lớp** (Mindset OS), tích hợp trực tiếp **OpenCode Go · DeepSeek v4.1 Flash** qua máy chủ Node.js cục bộ an toàn.

## Kiến Trúc 5 Lớp Của Mindset OS

1. **Thế giới quan lõi (Core Worldview):** Tuyên ngôn bản sắc, ma trận đổi hệ quy chiếu (Não mặc định vs. Não làm chủ) kèm chú giải thuật ngữ tâm lý gọn gàng (`<details>`), và các nguyên lý vận hành ngầm.
2. **Bản đồ hành trình tư duy 4 chặng:** Thiết lập từ trước → Điểm bùng phát ma sát (5 giây quyết định) → Tự điều hướng trong lúc làm → Neo bản sắc sau hành động (kèm bảng Stage Inspector).
3. **Bản dịch độc thoại nội tâm:** 5 tình huống cản trở thực tế ánh xạ `Vòng lặp bỏ cuộc` → `Câu lệnh chuyển mạch` → `Hành động 30 giây`.
4. **Tập dượt ma sát (Friction Simulator):** Kịch bản tương tác tính điểm độ khớp phản xạ.
5. **Giao thức cài đặt tuyến tính 7 ngày:** Checklist lưu tiến độ riêng theo từng bộ Mindset OS (`localStorage`).

Giao diện giữ nguyên phong cách **Apple iOS HIG** (Light `#F5F5F7` / Dark `#000000`, thẻ bo `22px`, thanh kính mờ, segmented controls, icon SVG nét mảnh, chuyển Sáng/Tối 1 chạm).

## Chạy Nhanh

Yêu cầu: **Node.js >= 18** (đã kiểm chứng trên Node 26, không cần cài thêm thư viện ngoài).

```bash
cd /Users/utronarcmake/Desktop/AAA
npm start
```

Hoặc nhấp đúp vào `start.command` trên macOS để khởi động và tự mở trình duyệt tại:

```text
http://127.0.0.1:3456
```

## Cấu Hình OpenCode Go · DeepSeek v4.1 Flash

Máy chủ tự động đọc cấu hình theo thứ tự ưu tiên:

1. Tham số truyền vào khi khởi tạo
2. Biến môi trường (`process.env`)
3. File `.env` cục bộ trong dự án (đã nằm trong `.gitignore`)
4. File toàn cục `~/.config/opencode-deepseek.env` (`chmod 600`, ngoài repo)

Các biến được hỗ trợ (xem `.env.example`):

```env
OPENCODE_API_KEY=your_opencode_api_key_here
OPENCODE_API_BASE=https://opencode.ai/inference/go/openai/v1
OPENCODE_MODEL=deepseek-v4.1-flash
OPENCODE_SESSION=ses_antigravity_byom_01
AGY_BYOM_URL=http://127.0.0.1:24180
HOST=127.0.0.1
PORT=3456
```

### Cơ chế bảo vệ & tương thích

- Chỉ cho phép duy nhất `deepseek-v4.1-flash`; chặn cứng `deepseek-v4.1-flash-fast` và `deepseek-v4-pro`.
- Gửi bắt buộc `User-Agent` trình duyệt (tránh Cloudflare 403/1010) và `x-opencode-session`.
- Chỉ đọc `choices[0].message.content` và bỏ hoàn toàn `reasoning_content` để đầu ra tiếng Việt sạch.
- Đặt `max_tokens: 12000`, tự động bóc code fence và sửa JSON bị cắt cụt (`repairTruncatedJson`).
- Tự động chuyển sang dự phòng cục bộ `agy-byom` (`POST /models/deepseek-v4.1-flash:generateContent`, lọc bỏ các part `thought: true`) nếu OpenCode Go gặp sự cố.
- **Bảo mật:** Khóa API chỉ tồn tại trong tiến trình máy chủ cục bộ, không bao giờ gửi xuống trình duyệt và không bao giờ commit lên Git.

## API Cục Bộ

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| `GET` | `/api/health` | Kiểm tra trạng thái máy chủ, model và nguồn cấu hình (không lộ key) |
| `POST` | `/api/generate` | Sinh Mindset OS 5 lớp từ `{ "topic", "context" }` và lưu vào `data/blueprints/` |
| `GET` | `/api/blueprints` | Liệt kê các bộ Mindset OS đã lưu trên đĩa |
| `POST` | `/api/blueprints` | Lưu/nhập một bộ Mindset OS dạng JSON |
| `DELETE` | `/api/blueprints/:id` | Xóa bộ Mindset OS đã lưu |

## Mở Rộng Giao Diện (`window.MINDSET_OS_ENGINE`)

```javascript
await window.MINDSET_OS_ENGINE.generate("Người đọc sách 30 phút mỗi ngày", "Hay bị xao nhãng bởi điện thoại");
window.MINDSET_OS_ENGINE.getBlueprints();
window.MINDSET_OS_ENGINE.getActiveBlueprint();
```

## Kiểm Thử

```bash
npm test
```
