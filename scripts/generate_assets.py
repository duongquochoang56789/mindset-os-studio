#!/usr/bin/env python3
"""Generate branded Apple iOS-style PWA icons and 1200x630 OG cover images for Mindset OS Suite."""
from __future__ import annotations

import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/Users/utronarcmake/Desktop/AAA")
PUBLIC = ROOT / "public"
ICON_SVG = PUBLIC / "icon.svg"


def data_url(path: Path, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"


def main() -> None:
    icon_b64 = data_url(ICON_SVG, "image/svg+xml")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            headless=True,
        )

        # 1) PWA & Apple Touch Icons
        def render_icon(size: int, out_name: str, rounded: bool = True, pad_ratio: float = 0.10) -> None:
            ctx = browser.new_context(viewport={"width": size, "height": size}, device_scale_factor=1)
            page = ctx.new_page()
            pad = size * pad_ratio
            inner = size - pad * 2
            radius = size * 0.225 if rounded else 0
            page.set_content(f"""<!doctype html><html><head><style>
              *{{margin:0;padding:0;box-sizing:border-box}}
              html,body{{width:{size}px;height:{size}px;background:#F5F5F7;overflow:hidden}}
              .wrap{{width:100%;height:100%;border-radius:{radius}px;overflow:hidden;
                background:radial-gradient(circle at 25% 20%, rgba(0,122,255,.16), transparent 55%),
                           radial-gradient(circle at 82% 85%, rgba(52,199,89,.16), transparent 52%),
                           linear-gradient(160deg,#FFFFFF,#EEF3FC);
                display:grid;place-items:center}}
              img{{width:{inner}px;height:{inner}px;display:block;filter:drop-shadow(0 6px 16px rgba(0,122,255,.22))}}
            </style></head><body><div class="wrap"><img src="{icon_b64}" alt=""></div></body></html>""")
            page.wait_for_timeout(100)
            dest = PUBLIC / out_name
            page.screenshot(path=str(dest), omit_background=True)
            ctx.close()
            print(f"Icon {out_name}: {dest.stat().st_size:,} bytes ({size}px)")

        render_icon(180, "apple-touch-icon.png", rounded=True, pad_ratio=0.11)
        render_icon(192, "icon-192.png", rounded=False, pad_ratio=0.11)
        render_icon(512, "icon-512.png", rounded=False, pad_ratio=0.11)

        # 2) OG Covers 1200x630 (Apple iOS HIG aesthetic)
        def render_og(filename: str, eyebrow: str, title: str, subtitle: str, pills: list[str], metric: str, accent: str = "#007AFF", dark: bool = False) -> None:
            bg_page = "#000000" if dark else "#F5F5F7"
            bg_card = "#1C1C1E" if dark else "#FFFFFF"
            bg_sub = "#2C2C2E" if dark else "#F2F2F7"
            text_pri = "#F5F5F7" if dark else "#1D1D1F"
            text_sec = "#A1A1A6" if dark else "#6E6E73"
            hairl = "rgba(255,255,255,0.12)" if dark else "rgba(0,0,0,0.07)"
            accent_soft = "rgba(10,132,255,0.20)" if dark else "rgba(0,122,255,0.10)"
            if dark and accent == "#007AFF":
                accent_glow = "#0A84FF"
            else:
                accent_glow = accent
            pills_html = "".join(f'<span class="pill">{p}</span>' for p in pills)
            html = f"""<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
              *{{margin:0;padding:0;box-sizing:border-box}}
              html,body{{width:1200px;height:630px;background:{bg_page};font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Inter","Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}}
              .canvas{{position:relative;width:1200px;height:630px;overflow:hidden;padding:56px 60px;display:flex;flex-direction:column;justify-content:space-between;
                background:
                  radial-gradient(circle at 88% 12%, {accent_soft} 0%, transparent 46%),
                  radial-gradient(circle at 12% 92%, rgba(52,199,89,.10) 0%, transparent 42%),
                  {bg_page};}}
              .top{{display:flex;align-items:center;justify-content:space-between}}
              .brand{{display:flex;align-items:center;gap:14px}}
              .brand img{{width:52px;height:52px;border-radius:14px;box-shadow:0 8px 20px rgba(0,122,255,.22)}}
              .brand-name{{font-size:22px;font-weight:700;color:{text_pri};letter-spacing:-0.02em}}
              .brand-sub{{font-size:13.5px;font-weight:500;color:{text_sec};margin-top:1px}}
              .badge{{display:inline-flex;align-items:center;gap:8px;padding:8px 16px;border-radius:999px;background:{accent_soft};color:{accent_glow};font-size:15px;font-weight:700;letter-spacing:.02em}}
              .hero{{max-width:960px}}
              .eyebrow{{font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:.09em;color:{accent_glow};margin-bottom:16px}}
              h1{{font-size:56px;line-height:1.1;font-weight:800;letter-spacing:-0.03em;color:{text_pri};margin-bottom:20px}}
              p{{font-size:22px;line-height:1.45;color:{text_sec};font-weight:450;max-width:880px}}
              .bottom{{display:flex;align-items:center;justify-content:space-between;gap:20px}}
              .pills{{display:flex;flex-wrap:wrap;gap:10px}}
              .pill{{padding:9px 16px;border-radius:12px;background:{bg_card};border:1px solid {hairl};font-size:15px;font-weight:600;color:{text_pri};box-shadow:0 2px 10px rgba(0,0,0,.04)}}
              .metric{{padding:12px 20px;border-radius:16px;background:{bg_card};border:1px solid {hairl};font-size:17px;font-weight:700;color:{accent_glow};white-space:nowrap;box-shadow:0 6px 24px rgba(0,0,0,.06)}}
            </style></head><body>
              <div class="canvas">
                <div class="top">
                  <div class="brand">
                    <img src="{icon_b64}" alt="">
                    <div>
                      <div class="brand-name">Mindset OS Suite</div>
                      <div class="brand-sub">mindset.brand.io.vn · Hệ điều hành Tư duy &amp; Hành động</div>
                    </div>
                  </div>
                  <span class="badge">{eyebrow}</span>
                </div>
                <div class="hero">
                  <h1>{title}</h1>
                  <p>{subtitle}</p>
                </div>
                <div class="bottom">
                  <div class="pills">{pills_html}</div>
                  <div class="metric">{metric}</div>
                </div>
              </div>
            </body></html>"""
            ctx = browser.new_context(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
            page = ctx.new_page()
            page.set_content(html)
            page.wait_for_timeout(120)
            dest = PUBLIC / filename
            page.screenshot(path=str(dest))
            ctx.close()
            print(f"OG {filename}: {dest.stat().st_size:,} bytes")

        render_og(
            "og-cover.png",
            "MINDSET · 5 LỚP",
            "Mindset OS Suite",
            "Bóc tách bất kỳ mục tiêu hoặc hình mẫu nào thành hệ điều hành tư duy 5 lớp, 18 thẻ ghi nhớ và trợ lý AI theo ngữ cảnh trang.",
            ["5 Phân hệ tư duy", "18 Flashcards 2 mặt", "7 ngày cài đặt", "AI Mini DeepSeek"],
            "mindset.brand.io.vn",
            accent="#007AFF",
        )
        render_og(
            "og-mindset-os.png",
            "PHÂN HỆ 01",
            "Mindset OS — 5 Tầng Tư Duy",
            "Thế giới quan lõi, Hành trình 4 chặng 24h, Bộ giải mã 6 độc thoại, Phòng tập dượt ma sát và Giao thức 7 ngày.",
            ["Identity Kernel", "4 chặng hành trình", "6 độc thoại", "5 kịch bản ma sát"],
            "4h00 sáng · 21h30 chốt",
            accent="#007AFF",
        )
        render_og(
            "og-flashcards.png",
            "PHÂN HỆ 02",
            "18 Flashcards Kích Hoạt Hành Động",
            "Thẻ 2 mặt lật 3D, chế độ toàn màn hình 100%, cơ chế tâm lý tự mở và Auto-Flow 4s / 6s / 10s.",
            ["Gym 4h sáng", "Độc lập tin nhắn", "Phát triển liên tục"],
            "18 thẻ · 3 trụ cột",
            accent="#34C759",
        )
        render_og(
            "og-studio.png",
            "PHÂN HỆ 03 · AI STUDIO",
            "Bóc Tách Mục Tiêu Bằng DeepSeek AI",
            "Sinh Mindset OS 5 lớp riêng cho bất kỳ thói quen hay hình mẫu nào kèm Trợ lý AI Mini đọc trực tiếp ngữ cảnh trang.",
            ["OpenCode Go · DeepSeek v4.1 Flash", "Trợ lý AI Mini", "Xuất / nhập JSON"],
            "Cloudflare Worker 24/7",
            accent="#007AFF",
        )
        render_og(
            "og-guide.png",
            "CẨM NANG HỆ ĐIỀU HÀNH TƯ DUY",
            "Kiến Thức Tâm Lý Hành Vi Thực Chiến",
            "Hướng dẫn 5 lớp Mindset OS, phân tích bản đồ tư duy mẫu và từ điển thuật ngữ tâm lý áp dụng ngay trong 30 giây.",
            ["Hướng dẫn 5 lớp", "Bản đồ mẫu", "18 thẻ độc thoại", "Từ điển tâm lý"],
            "Free · Tiếng Việt",
            accent="#007AFF",
        )

        browser.close()


if __name__ == "__main__":
    main()
