# Mindset OS — Apple iOS Design System

## 1. Triết lý thẩm mỹ
- Tối giản, tĩnh lặng, sắc nét kiểu Apple iOS / macOS.
- Mặc định **Light Mode** (`#F5F5F7` canvas, `#FFFFFF` surface), hỗ trợ chuyển mượt sang **Dark Mode** (`#000000` canvas, `#1C1C1E` surface).
- **Không dùng Emoji** trong giao diện UI; sử dụng icon **SVG nét mảnh** (`stroke-width: 1.8 - 2.0`).
- Thanh topbar kính mờ (`backdrop-filter: saturate(180%) blur(20px)`), nút chuyển tab chuẩn **iOS Segmented Control**.

## 2. Design Tokens (CSS Variables)
| Token | Light Mode | Dark Mode | Mục đích |
| :--- | :--- | :--- | :--- |
| `--bg-app` | `#F5F5F7` | `#000000` | Nền toàn trang |
| `--bg-card` | `#FFFFFF` | `#1C1C1E` | Bề mặt thẻ chính |
| `--bg-card-subtle` | `#F9F9FB` | `#2C2C2E` | Khối nội dung phụ |
| `--text-primary` | `#1D1D1F` | `#F5F5F7` | Chữ chính |
| `--text-secondary` | `#6E6E73` | `#A1A1A6` | Chữ phụ |
| `--accent` | `#007AFF` | `#0A84FF` | Màu nhấn Apple System Blue |
| `--green` | `#34C759` | `#30D158` | Trạng thái hoàn thành / Công tắc tư duy |
| `--red` | `#FF3B30` | `#FF453A` | Bẫy não / Độc thoại mặc định |
| `--border-subtle` | `rgba(0,0,0,0.06)` | `rgba(255,255,255,0.09)` | Đường viền mảnh 1px |
| `--radius-card` | `22px - 24px` | `22px - 24px` | Bo góc thẻ chuẩn iOS |

## 3. Typography & Responsive
- Font stack: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, sans-serif`.
- Ở chế độ Toàn màn hình Flashcards, sử dụng `clamp()` cho cỡ chữ (`clamp(1.5rem, 3.2vw, 2.65rem)`) và cột đọc căn giữa `max-width: 980px` để đọc rõ từ xa mà không sinh thanh cuộn dọc.
