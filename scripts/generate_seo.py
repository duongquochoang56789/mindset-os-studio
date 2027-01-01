#!/usr/bin/env python3
"""Generate full technical & long-tail SEO encyclopedia for Mindset OS Suite (https://mindset.brand.io.vn).

Produces clean-path static pages (no query params in sitemap):
- 5 flagship hub/detail pages:
    gioi-thieu/index.html
    mindset-os-5-lop/index.html
    flashcards-kich-hoat-hanh-dong/index.html
    ai-studio/index.html
    cam-nang/index.html
- 18/flashcard/<slug>/index.html (one rich static SEO page per flashcard)
- 18/tu-duy/<slug>/index.html (deep-dive 5-layer mindset OS pages per key habit/identity)
- 12/tam-ly/<slug>/index.html (behavioral psychology glossary encyclopedia pages)
- 3 he-dieu-hanh/<slug>/index.html (full static breakdowns of 3 built-in Mindset OS blueprints)
- hub.html (interactive searchable knowledge hub)
- sitemap.xml (53 clean URLs, zero query URLs)
- robots.txt, manifest.json (upgraded PWA manifest)
"""
from __future__ import annotations

import html
import json
import re
import subprocess
import unicodedata
from pathlib import Path

ROOT = Path("/Users/utronarcmake/Desktop/AAA")
PUBLIC = ROOT / "public"
DOMAIN = "https://mindset.brand.io.vn"
LASTMOD = "2027-01-02"

CATEGORY_LABEL = {
    "gym": "Gym 4h Sáng",
    "message": "Độc Lập Tin Nhắn",
    "growth": "Phát Triển Liên Tục",
}
CATEGORY_SLUG = {
    "gym": "gym-4h-sang",
    "message": "doc-lap-tin-nhan",
    "growth": "phat-trien-lien-tuc",
}


def esc(text: str) -> str:
    return html.escape(str(text or ""), quote=True)


def slugify_vi(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return re.sub(r"-{2,}", "-", text) or "muc"


def load_blueprints() -> list[dict]:
    code = r'''
const fs = require("fs");
global.window = {};
eval(fs.readFileSync("/Users/utronarcmake/Desktop/AAA/public/default-blueprints.js", "utf8"));
console.log(JSON.stringify(global.window.DEFAULT_BLUEPRINTS || []));
'''
    out = subprocess.check_output(["node", "-e", code], text=True)
    return json.loads(out)


def load_flashcards() -> list[dict]:
    return json.loads((PUBLIC / "data" / "flashcards-deck.json").read_text(encoding="utf-8"))


def load_static_blueprint() -> dict:
    return json.loads((PUBLIC / "data" / "mindset-os-blueprint.json").read_text(encoding="utf-8"))


def extract_terms(blueprints: list[dict], flashcards: list[dict], static_bp: dict) -> list[dict]:
    seen: dict[str, dict] = {}
    for bp in blueprints:
        for r in bp.get("reframes") or []:
            t = (r.get("term") or "").strip()
            e = (r.get("termExplain") or "").strip()
            if t and t not in seen:
                seen[t] = {"term": t, "explain": e, "source": bp.get("title", "")}
        for s in bp.get("stages") or []:
            t = (s.get("trapTerm") or "").strip()
            e = (s.get("trapExplain") or "").strip()
            if t and t not in seen:
                seen[t] = {"term": t, "explain": e, "source": bp.get("title", "")}
    for fc in flashcards:
        t = (fc.get("psychTerm") or "").strip()
        e = (fc.get("psychExplain") or "").strip()
        if t and t not in seen:
            seen[t] = {"term": t, "explain": e, "source": "Flashcards 2 Mặt"}
    for r in static_bp.get("worldview", {}).get("reframingMatrix") or []:
        g = r.get("glossary")
        if g and g.get("term") and g["term"] not in seen:
            seen[g["term"]] = {"term": g["term"], "explain": g.get("explain", ""), "source": "Mindset OS 5 Lớp"}
    for s in static_bp.get("journey") or []:
        for trap in s.get("traps") or []:
            t = (trap.get("term") or "").strip()
            if t and t not in seen:
                seen[t] = {"term": t, "explain": trap.get("explain", ""), "source": "Mindset OS 5 Lớp"}
    return list(seen.values())


def render_nav(prefix: str, active: str = "") -> str:
    items = [
        ("index.html", "Suite"),
        ("mindset-os.html", "Mindset OS"),
        ("mindset-flashcards.html", "Flashcards"),
        ("studio.html", "AI Studio"),
        ("dashboard.html", "AI Dashboard"),
        ("hub.html", "Cẩm nang"),
    ]
    links = []
    for href, label in items:
        cls = "nav-link active" if href == active else "nav-link"
        links.append(f'<a class="{cls}" href="{prefix}{href}">{esc(label)}</a>')
    return (
        '<header class="ios-topbar">'
        '<div class="topbar-inner">'
        f'<a class="brand" href="{prefix}index.html">'
        f'<img src="{prefix}icon.svg" width="28" height="28" alt="Mindset OS Suite" />'
        '<div><span class="brand-title">Mindset OS Workspace</span><span class="brand-sub">Thẻ Tư Duy &amp; Hệ điều hành 5 lớp</span></div>'
        '</a>'
        '<nav class="top-nav" aria-label="Điều hướng chính">' + "".join(links) + '</nav>'
        '<div class="top-actions"><a class="ios-btn primary small" href="' + prefix + 'dashboard.html">✦ Tạo thẻ tư duy</a></div>'
        '</div>'
        '</header>'
    )


def render_footer(prefix: str) -> str:
    return (
        '<footer class="site-footer">'
        '<div class="footer-inner">'
        '<div>'
        '<div class="footer-brand">Mindset OS Suite · mindset.brand.io.vn</div>'
        '<p class="footer-desc">Nền tảng bóc tách hệ điều hành tư duy 5 lớp, 18 Thẻ Tư Duy flashcards kích hoạt hành động và AI Studio kết hợp Trợ lý AI Mini theo ngữ cảnh trang.</p>'
        '</div>'
        '<div class="footer-links">'
        f'<a href="{prefix}index.html">Suite</a>'
        f'<a href="{prefix}mindset-os.html">Mindset OS</a>'
        f'<a href="{prefix}mindset-flashcards.html">Flashcards</a>'
        f'<a href="{prefix}studio.html">AI Studio</a>'
        f'<a href="{prefix}dashboard.html">AI Dashboard</a>'
        f'<a href="{prefix}hub.html">Cẩm nang</a>'
        f'<a href="{prefix}sitemap.xml">Sitemap</a>'
        '</div>'
        '</div>'
        '</footer>'
        '<script src="' + prefix + 'lovable-theme.js" defer></script>'
        '<script src="' + prefix + 'seo-theme.js" defer></script>'
        '<script defer src="' + prefix + 'rich-md.js"></script>'
        '<script defer src="' + prefix + 'ai-mini.js"></script>'
    )


def jsonld_script(obj: dict) -> str:
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "</script>"


def base_head(
    *,
    title: str,
    description: str,
    keywords: str,
    canonical: str,
    prefix: str,
    og_image: str,
    og_type: str = "website",
    extra_ld: list[dict] | None = None,
    faq: list[tuple[str, str]] | None = None,
) -> str:
    ld_graph = [
        {
            "@type": "WebSite",
            "@id": f"{DOMAIN}/#website",
            "url": f"{DOMAIN}/",
            "name": "Mindset OS Suite",
            "inLanguage": "vi-VN",
            "description": "Nền tảng bóc tách hệ điều hành tư duy 5 lớp, flashcards 2 mặt và AI Studio kết hợp Trợ lý AI Mini.",
            "publisher": {"@id": f"{DOMAIN}/#organization"},
        },
        {
            "@type": "Organization",
            "@id": f"{DOMAIN}/#organization",
            "name": "Mindset OS Suite",
            "url": f"{DOMAIN}/",
            "logo": f"{DOMAIN}/icon-512.png",
            "founder": {"@type": "Person", "name": "Hoàng Dương"},
        },
    ]
    if extra_ld:
        ld_graph.extend(extra_ld)
    if faq:
        ld_graph.append(
            {
                "@type": "FAQPage",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": q,
                        "acceptedAnswer": {"@type": "Answer", "text": a},
                    }
                    for q, a in faq
                ],
            }
        )
    ld = {"@context": "https://schema.org", "@graph": ld_graph}
    return f"""<!DOCTYPE html>
<html lang="vi" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(description)}" />
  <meta name="keywords" content="{esc(keywords)}" />
  <meta name="author" content="Hoàng Dương" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="theme-color" content="#1d4ed8" />
  <link rel="canonical" href="{esc(canonical)}" />
  <link rel="alternate" hreflang="vi" href="{esc(canonical)}" />
  <link rel="alternate" hreflang="x-default" href="{esc(canonical)}" />
  <link rel="icon" href="{prefix}icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="{prefix}apple-touch-icon.png" />
  <link rel="manifest" href="{prefix}manifest.json" />
  <link rel="stylesheet" href="{prefix}seo-pages.css" />
  <link rel="stylesheet" href="{prefix}lovable-theme.css" />
  <link rel="stylesheet" href="{prefix}ai-mini.css" />
  <meta property="og:type" content="{esc(og_type)}" />
  <meta property="og:site_name" content="Mindset OS Suite" />
  <meta property="og:locale" content="vi_VN" />
  <meta property="og:url" content="{esc(canonical)}" />
  <meta property="og:title" content="{esc(title)}" />
  <meta property="og:description" content="{esc(description)}" />
  <meta property="og:image" content="{esc(og_image)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="{esc(title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{esc(title)}" />
  <meta name="twitter:description" content="{esc(description)}" />
  <meta name="twitter:image" content="{esc(og_image)}" />
  {jsonld_script(ld)}
</head>
<body>
"""


def breadcrumb_ld(items: list[tuple[str, str]]) -> dict:
    return {
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": url}
            for i, (name, url) in enumerate(items)
        ],
    }


def render_breadcrumb(items: list[tuple[str, str]]) -> str:
    parts = []
    for i, (name, url) in enumerate(items):
        if i == len(items) - 1:
            parts.append(f'<span class="crumb-cur">{esc(name)}</span>')
        else:
            # relative link computed by caller via url
            parts.append(f'<a href="{esc(url)}">{esc(name)}</a><span class="crumb-sep">/</span>')
    return '<nav class="breadcrumb" aria-label="Breadcrumb">' + "".join(parts) + "</nav>"


# 18 rich mindset OS topic profiles derived from real flashcard mechanics (no generic fluff)
TOPIC_PROFILES = [
    {
        "fc_id": "gym-1",
        "slug": "day-som-4h-chong-thuong-luong",
        "title": "Dậy sớm 4h sáng — Kỹ thuật chống thương lượng 5 giây đầu",
        "h1": "Hệ điều hành tư duy: Dậy 4h sáng không thương lượng",
        "category": "gym",
        "summary": "Cách người làm chủ 4h sáng cắt đứt vòng lặp đàm phán với giường ngủ ngay từ 21h30 tối hôm trước, biến 5 giây đầu tiên thành phản xạ vật lý.",
        "identity": "Tôi không đàm phán với bản ngã lúc nửa tỉnh. Quyết định dậy 4h được chốt từ 21h30 tối qua — lúc 4h chỉ có lệnh thực thi.",
        "mistake": "Nằm trên giường cân nhắc 'ngủ thêm 10 phút cho tỉnh' rồi bấm Snooze liên tục.",
        "switch": "Đếm ngược 3-2-1, tung chăn, đặt 2 bàn chân chạm sàn lạnh và đứng thẳng dậy trong 5 giây.",
        "micro": "21h30 tối: soạn quần áo tập cạnh cửa, sạc điện thoại xa giường và đặt báo thức rời.",
        "steps": [
            "21h30 chốt sổ quyết định: mọi việc tương lai chuyển sang hàng đợi 11h30 ngày mai.",
            "4h00 sáng: chỉ thực thi vòng lặp vật lý gồm chân chạm sàn, uống 200ml nước ấm, mặc đồ tập sẵn.",
            "Ngoài khung giờ 4h-7h sáng: vùng cấm thông báo bằng chế độ Focus nhiệt độ máy.",
            "Sau 5h30: đánh dấu chuỗi ngày trên bảng 7 ngày để neo bản sắc.",
        ],
    },
    {
        "fc_id": "gym-2",
        "slug": "tap-gym-troi-lanh-mua-khong-bo-cuoc",
        "title": "Tập gym 4h sáng trời lạnh mưa — Lật ngược Thiên kiến thoải mái",
        "h1": "Hệ điều hành tư duy: Tập gym khi thời tiết xấu",
        "category": "gym",
        "summary": "Phá vỡ lý do 'trời lạnh mưa sợ cảm' mà não luôn dựng sẵn để giữ bạn trong vùng an toàn, biến môi trường bất lợi thành bộ lọc ý chí.",
        "identity": "Kỷ luật của tôi không phụ thuộc vào dự báo thời tiết hay cảm giác tiện nghi tức thời.",
        "mistake": "Lấy thời tiết và nhịp sinh học làm cớ hoãn buổi tập sang 'hôm khác tập bù'.",
        "switch": "Thời tiết xấu là bộ lọc tự nhiên loại bỏ đám đông. Chuẩn bị đúng 30 giây rồi bước ra cửa.",
        "micro": "Mặc ngay bộ đồ tập soạn sẵn cạnh cửa và uống một cốc nước ấm lớn trước khi kịp suy nghĩ tiếp.",
        "steps": [
            "Tối hôm trước: đặt thêm áo khoác gió và đồ tập đúng vị trí mở mắt thấy ngay.",
            "4h00: mặc đồ trong 30 giây, không mở màn hình check thời tiết.",
            "4h15: đến phòng gym, khởi động nhẹ 5 phút dưới ánh sáng đủ.",
            "5h30: ghi nhận đây là ngày rèn thần kinh thép đáng giá nhất tuần.",
        ],
    },
    {
        "fc_id": "gym-3",
        "slug": "bo-nut-snooze-cat-chiet-khau-qua-muc",
        "title": "Bỏ nút Snooze — Cắt đứt Chiết khấu quá mức (Hyperbolic Discounting)",
        "h1": "Hệ điều hành tư duy: Loại bỏ hoàn toàn nút Snooze",
        "category": "gym",
        "summary": "Hiểu cơ chế não đánh giá 5 phút ngủ ngay lập tức cao hơn cả năng lượng bền bỉ trong 16 giờ tới, và cách vô hiệu hóa bẫy này bằng môi trường.",
        "identity": "Tôi chọn năng lượng gốc cho cả ngày thay vì 5 phút êm ái chập chờn phá nát buổi sáng.",
        "mistake": "Đặt điện thoại ngay đầu giường và bấm ngủ thêm 5-9 phút nhiều lần.",
        "switch": "Nút Snooze là nút xác nhận thất bại đầu tiên trong ngày. Rửa mặt nước lạnh ngay khi đứng dậy.",
        "micro": "Đặt báo thức rời cách giường 3 mét để bắt buộc phải bước xuống sàn mới tắt được chuông.",
        "steps": [
            "21h30: tắt toàn bộ chuông lặp 9 phút (snooze) trên điện thoại.",
            "4h00: bước xuống giường tắt chuông, đi thẳng vào nhà vệ sinh rửa mặt lạnh.",
            "4h10: bật ánh sáng phòng sáng trưng để đánh thức vỏ não trước trán.",
            "4h15: bắt đầu phiên tập nhẹ hoặc giãn cơ cường độ thấp.",
        ],
    },
    {
        "fc_id": "gym-4",
        "slug": "hoan-thanh-2-hiep-cuoi-stress-inoculation",
        "title": "Vượt mệt mỏi hiệp tạ cuối — Cơ chế Tiêm chủng áp lực",
        "h1": "Hệ điều hành tư duy: Vượt qua 2 hiệp cuối khi cơ thể đòi dừng",
        "category": "gym",
        "summary": "Phân biệt rõ mệt mỏi sinh lý có thể hồi phục với giới hạn thật sự, và cách biến áp lực có kiểm soát thành liều vắc-xin cho hệ thần kinh.",
        "identity": "Tôi không bỏ dở giữa hiệp chỉ vì cảm giác khó chịu tạm thời.",
        "mistake": "Cắt bớt 2 hiệp cuối khi vừa ra mồ hôi để về sớm vì 'nghĩ là đủ'.",
        "switch": "Những hiệp đầu chỉ là khởi động. 2 hiệp cuối là nơi cơ bắp và ý chí thực sự nâng cấp.",
        "micro": "Hít sâu 4 giây, thở ra chậm, đặt tay lên thanh đòn và hoàn thành trọn vẹn hiệp tiếp theo.",
        "steps": [
            "Trước hiệp: chốt sẵn số hiệp và mức tạ an toàn từ trước khi cảm xúc thay đổi.",
            "Giữa hiệp: dùng nhịp thở 4 giây vào - 6 giây ra thay vì mở điện thoại.",
            "Hiệp cuối: chỉ tập trung 1 động tác hiện tại, không nhìn đồng hồ tính phút còn lại.",
            "Kết thúc: ghi 1 dòng về hiệp khó nhất đã vượt qua hôm nay.",
        ],
    },
    {
        "fc_id": "gym-5",
        "slug": "tap-gym-ngay-luoi-luat-khong-dut-chuoi",
        "title": "Tập gym ngày cực lười — Luật 20 phút & Không đứt chuỗi",
        "h1": "Hệ điều hành tư duy: Vẫn xuất hiện vào ngày lười cực độ",
        "category": "gym",
        "summary": "Phá bẫy ngụy biện 'được ăn cả ngã về không' bằng thỏa thuận tối thiểu 10 phút khởi động, bảo vệ chuỗi liên tục tuyệt đối qua ngày mệt mỏi.",
        "identity": "Tôi xuất hiện đều đặn ngay cả những ngày không có cảm hứng tập luyện.",
        "mistake": "Nghĩ rằng buổi tập không nặng bằng mọi hôm thì không có giá trị nên nghỉ hẳn.",
        "switch": "Một buổi tập ngắn 20 phút nhẹ vẫn thắng tuyệt đối một kế hoạch hoàn hảo nhưng bỏ tập.",
        "micro": "Thỏa thuận tối thiểu: chỉ cần xỏ giày đến phòng gym khởi động 10 phút, sau đó vẫn được quyền về sớm.",
        "steps": [
            "Chấp nhận hôm nay là ngày nhẹ: mục tiêu duy nhất là mở cửa phòng gym.",
            "Khởi động 10 phút giãn cơ và cardio chậm để đánh giá lại trạng thái cơ thể.",
            "Hoàn thành tối thiểu 15-20 phút vận động nhẹ nhàng và rời đi vui vẻ.",
            "Bảo vệ luật không bỏ lỡ 2 ngày liên tiếp.",
        ],
    },
    {
        "fc_id": "gym-6",
        "slug": "tai-dinh-khung-tap-gym-4h-la-dac-quyen",
        "title": "Đổi góc nhìn gym 4h — Từ 'phải hành xác' sang 'đặc quyền'",
        "h1": "Hệ điều hành tư duy: Tái định khung buổi tập 4h sáng",
        "category": "gym",
        "summary": "Cách Cognitive Reframing chuyển cảm giác bị ép buộc thành quyền làm chủ trong khung giờ VIP không nhiễu sóng nhất trong ngày.",
        "identity": "4h sáng là khung giờ VIP không nhiễu sóng để tôi nạp năng lượng gốc và khóa quyền làm chủ cả ngày.",
        "mistake": "Tự kể câu chuyện 'sao mình khổ thế này trong khi người khác đang ngủ ngon'.",
        "switch": "Tôi không đi tập cho xong nghĩa vụ — tôi đang sở hữu 90 phút tĩnh lặng tuyệt đối trước khi thế giới thức giấc.",
        "micro": "Mỉm cười nhẹ khi bước vào phòng gym vắng lặng, hít một hơi sâu và bắt đầu 5 phút khởi động.",
        "steps": [
            "Đổi từ ngôn ngữ 'Tôi phải' sang 'Tôi được' trong mọi ghi chú cá nhân.",
            "Quan sát cảm giác bình yên của không gian vắng khi thành phố còn ngủ.",
            "Chốt 1 kết quả cụ thể gặt được trước 7h sáng.",
            "Nhắc lại bản sắc mới sau khi rời phòng gym.",
        ],
    },
    {
        "fc_id": "msg-1",
        "slug": "khong-lic-dien-thoai-du-chi-5-giay",
        "title": "Không liếc điện thoại khi làm việc sâu — Chặn Dư chấn chú ý",
        "h1": "Hệ điều hành tư duy: Không liếc 5 giây khi làm việc sâu",
        "category": "message",
        "summary": "Hiểu rõ Attention Residue khiến một cú nhìn lướt 5 giây phá nát 15-23 phút tập trung tiếp theo, và cách loại bỏ ma sát này bằng đòn bẩy vật lý.",
        "identity": "Sự tập trung của tôi đắt giá hơn mọi tiếng rung thông báo trên màn hình.",
        "mistake": "Tin vào ảo giác 'chỉ xem 5 giây thôi không sao' rồi rơi vào chuỗi lướt liên tục.",
        "switch": "Không có cái gì là liếc 5 giây. Một lần nhìn lướt để lại rác suy nghĩ suốt 20 phút sau.",
        "micro": "Úp ngược điện thoại xuống mặt bàn hoặc cất vào ngăn kéo, hít 1 nhịp sâu và quay lại đúng dòng việc.",
        "steps": [
            "Sáng trước khối Deep Work: đặt điện thoại ở phòng khác hoặc cất ngăn kéo.",
            "Khi điện thoại rung: không chạm vào, giữ nhịp thở và nhìn lại đoạn văn đang làm.",
            "Ghi các ý nghĩ chợt nảy ra ra giấy nháp để tránh nghĩ sang chuyện khác.",
            "Kết thúc khối 60-90 phút mới kiểm tra thông báo theo lô.",
        ],
    },
    {
        "fc_id": "msg-2",
        "slug": "het-ay-nay-khi-cham-rep-canh-giai-people-pleasing",
        "title": "Hết áy náy khi trả lời chậm — Cắt Phản xạ chiều lòng",
        "h1": "Hệ điều hành tư duy: Không để cảm giác áy náy điều khiển phản hồi",
        "category": "message",
        "summary": "Tách giá trị bản thân khỏi tốc độ phản hồi 24/7, thay phản xạ People-Pleasing bằng nguyên tắc trả lời chất lượng trong khung giờ cố định.",
        "identity": "Tôi là người có mục tiêu rõ ràng, không phải tổng đài trực tuyến 24/7.",
        "mistake": "Thấy để tin nhắn 2 tiếng là bứt rứt, sợ đối phương nghĩ mình chảnh rồi vội rep hời hợt.",
        "switch": "Sự tôn trọng đến từ chất lượng khi tôi xuất hiện, không phải từ việc có mặt tức thì.",
        "micro": "Nhắc lại khung giờ cố định 11h30 / 17h30 rồi quay lại hoàn thành khối việc đang làm.",
        "steps": [
            "Tắt hiển thị đã xem / đã nhận nếu cảm giác bứt rứt xuất hiện liên tục.",
            "Chia ngày thành 2 khung xử lý tin nhắn cố định 11h30 và 17h30.",
            "Soạn phản hồi ngắn gọn, rõ ý, không mở đầu bằng lời xin lỗi rườm rà.",
            "Chấp nhận rằng không thể làm hài lòng mọi yêu cầu đồng thời.",
        ],
    },
    {
        "fc_id": "msg-3",
        "slug": "khong-fomo-nhom-chat-20-tin-hieu-zeigarnik",
        "title": "Chặn FOMO nhóm chat 20 tin nhắn — Hóa giải Zeigarnik Effect",
        "h1": "Hệ điều hành tư duy: Không chạy theo dấu chấm đỏ nhóm chat",
        "category": "message",
        "summary": "Cách não bị ám ảnh bởi các chuỗi hội thoại dang dở (Zeigarnik Effect), và mẹo ghi chú ngoài '11h30 check' giúp đóng vòng lặp nhận thức ngay lập tức.",
        "identity": "Tôi tiêu thụ tín hiệu có giá trị, không đuổi theo tiếng ồn đám đông.",
        "mistake": "Sợ bỏ lỡ tin nóng nên bấm vào xem nhóm chat đang nổ 20 thông báo giữa giờ làm.",
        "switch": "95% nội dung nhóm chat là nhiễu sóng. Việc thực sự đánh sập hệ thống sẽ được gọi điện trực tiếp.",
        "micro": "Tắt thông báo (Mute) nhóm chat trong 8 tiếng và ghi giấy nháp: 'Check nhóm lúc 11h30'.",
        "steps": [
            "Mute mọi nhóm chat trong 8 tiếng, chỉ giữ chuông gọi điện khẩn cấp.",
            "Mỗi khi tò mò, ghi 3 chữ ra sổ nháp thay vì mở điện thoại.",
            "Đến 11h30 mở đọc lướt 2 phút có chủ đích, không trả lời ngay các chủ đề lan man.",
            "Lưu trữ các nhóm có tỷ lệ nhiễu trên tín hiệu cao.",
        ],
    },
    {
        "fc_id": "msg-4",
        "slug": "khong-voi-xin-loi-khi-bi-giuc-rep",
        "title": "Bị nhắn 'sao không thấy rep?' — Phản hồi bình tĩnh không xin lỗi",
        "h1": "Hệ điều hành tư duy: Giữ ranh giới khi người khác giục trả lời",
        "category": "message",
        "summary": "Phân biệt sự vội vàng của người khác (Other People's Agenda) với tình huống khẩn cấp thật của mình, và mẫu câu phản hồi 2 câu giữ bình thản.",
        "identity": "Tôi giữ ranh giới bình thản và dạy người khác cách tôn trọng nhịp tập trung của tôi.",
        "mistake": "Cuống cuồng xin lỗi dài dòng hoặc bực bội im lặng suốt ngày cho bõ tức.",
        "switch": "Sự vội vàng của đối phương không đồng nghĩa với sự cố khẩn cấp của tôi.",
        "micro": "Đến khung giờ Batching trả lời gọn 2 câu: 'Mình vừa trong ca tập trung không mở máy. Về việc bạn hỏi thì...'",
        "steps": [
            "Ghi nhận cảm giác cuống cuồng nhưng không hành động ngay lúc đó.",
            "Đánh giá: đây có phải khẩn cấp thực sự hay chỉ là yêu cầu phản hồi nhanh?",
            "Phản hồi lịch sự, thẳng vào nội dung, không tự trách mình.",
            "Duy trì nhất quán khung giờ xử lý tin nhắn trong nhiều tuần.",
        ],
    },
    {
        "fc_id": "msg-5",
        "slug": "ngung-check-dien-thoai-khoang-nghi-cung-co-ngat-quang",
        "title": "Ngừng check điện thoại khoảng nghỉ — Phá Củng cố ngắt quãng",
        "h1": "Hệ điều hành tư duy: Không rút điện thoại ra giữa khoảng nghỉ",
        "category": "message",
        "summary": "Cơ chế Intermittent Reinforcement biến khoảng nghỉ 2 phút thành phản xạ vô thức móc điện thoại; thay bằng nghi thức hồi phục não bộ 5 nhịp thở.",
        "identity": "Tôi làm chủ cả những khoảng trống nhỏ nhất trong ngày.",
        "mistake": "Vừa hết một hiệp tạ hoặc xong đầu việc là phản xạ mở điện thoại ngay.",
        "switch": "Khoảng nghỉ là lúc não tổng hợp kiến thức và hồi năng lượng, không phải lúc nạp thêm thông tin rác.",
        "micro": "Để điện thoại trong túi, đứng dậy vươn vai, nhìn xa 20 giây và hít thở chậm 5 nhịp.",
        "steps": [
            "Quy luật vật lý: trong giờ tập, điện thoại nằm trong tủ đồ hoặc phòng khác.",
            "Mỗi lần nghỉ 2 phút: đứng lên, mở rộng vai và thở 4-6.",
            "Tránh kiểm tra tin nhắn tranh thủ vì nó phá vỡ trạng thái hồi phục.",
            "Giữ thói quen này cả khi chuyển sang khối việc Deep Work.",
        ],
    },
    {
        "fc_id": "msg-6",
        "slug": "21h30-dong-may-khong-rep-nop-cho-xong",
        "title": "21h30 đóng máy — Không trả lời nốt tin nhắn trước khi ngủ",
        "h1": "Hệ điều hành tư duy: Chốt sổ hộp thư lúc 21h30 để bảo vệ giấc ngủ",
        "category": "message",
        "summary": "Cắt vòng lặp Bedtime Procrastination khi trả lời tin nhắn lúc 21h30 lại sinh thêm 3 tin mới lúc 21h35, bảo vệ điểm neo 21h30 để quyết định buổi 4h sáng.",
        "identity": "Hộp thư không bao giờ tự trống — giấc ngủ và ngày mai mới là ưu tiên tuyệt đối.",
        "mistake": "Nghĩ rằng chỉ cần rep nốt 2-3 tin nhắn lặt vặt cho xong việc rồi hẵng ngủ.",
        "switch": "Trả lời tin nhắn muộn chỉ tạo thêm cuộc hội thoại mới. Tắt máy đúng giờ là đang thiết kế ngày mai.",
        "micro": "Đặt chế độ Focus 21h30-07h00, cắm sạc điện thoại xa giường và lên giường đúng giờ.",
        "steps": [
            "21h00: xem lướt lần cuối, chốt các việc gấp thật sự trong 5 phút.",
            "21h30: bật Focus Không làm phiền tự động đến 07h00 sáng.",
            "21h30-22h00: đọc sách giấy hoặc chuẩn bị đồ cho sáng mai, không xem màn hình.",
            "22h00: tắt đèn, để điện thoại ngoài tầm với của giường.",
        ],
    },
    {
        "fc_id": "grow-1",
        "slug": "yeu-su-nham-chan-lai-kep-plateau-latent-potential",
        "title": "Yêu sự lặp lại nhàm chán — Đi qua Thung lũng thất vọng",
        "h1": "Hệ điều hành tư duy: Duy trì lãi kép qua giai đoạn nhàm chán",
        "category": "growth",
        "summary": "Hiểu Plateau of Latent Potential: kết quả chưa nở không phải vì lặp lại vô ích, mà vì hệ thống đang tích năng lượng dưới ngưỡng hiển thị.",
        "identity": "Tôi là người chuyên nghiệp yêu sự lặp lại chuẩn xác mỗi ngày thay vì chờ cảm giác phấn khích.",
        "mistake": "Thấy nhàm chán khi đọc sách, học kỹ năng hay tập luyện mỗi ngày nên đổi liên tục để tìm cảm hứng.",
        "switch": "Sự nhàm chán là cái giá bắt buộc của lãi kép. Người nghiệp dư tìm phấn khích, người chuyên nghiệp giữ nhịp.",
        "micro": "Chốt lại 1 khối lượng tối thiểu cố định cho hôm nay (ví dụ 20 phút) và tick xong là thắng.",
        "steps": [
            "Gắn thói quen vào giờ cố định trong ngày thay vì đợi hứng.",
            "Ghi nhật ký số lần xuất hiện thay vì kỳ vọng kết quả ngoạn mục mỗi tuần.",
            "Chia mục tiêu lớn thành mốc 30 ngày để thấy chuyển biến thực tế.",
            "Đánh dấu hoàn thành trước khi lên giường để đóng vòng lặp.",
        ],
    },
    {
        "fc_id": "grow-2",
        "slug": "cat-tri-hoan-viec-kho-bang-nang-luong-kich-hoat-2-phut",
        "title": "Cắt trì hoãn việc khó bằng Luật 2 phút — Hạ Năng lượng kích hoạt",
        "h1": "Hệ điều hành tư duy: Bắt đầu việc khó trong 2 phút chạm tay",
        "category": "growth",
        "summary": "Nhận diện trì hoãn trá hình (đi dọn dẹp, làm việc vặt để né việc lõi) và dùng ngưỡng Activation Energy 2 phút để kích động não bộ.",
        "identity": "Tôi chạm tay vào việc khó nhất trước khi não kịp bày ra cuộc thương lượng hoàn hảo.",
        "mistake": "Đi dọn bàn, trả lời tin nhắn lặt vặt hoặc lập kế hoạch mãi để né việc cốt lõi.",
        "switch": "Cảm giác ngại bắt đầu sẽ tan sau đúng 2 phút chạm tay vào hành động nhỏ nhất.",
        "micro": "Mở đúng tài liệu / trang sách / file dự án và đặt hẹn giờ 2 phút chỉ để viết hoặc đọc 3 dòng đầu.",
        "steps": [
            "Mỗi sáng chọn đúng 1 việc khó nhất và làm trước khối việc vặt.",
            "Chia bước đầu tiên nhỏ đến mức không thể từ chối (mở file, viết 1 câu).",
            "Cấm tuyệt đối dùng mạng xã hội hay dọn dẹp trước khi xong 2 phút khởi động.",
            "Sau 2 phút, tự do chọn tiếp tục 25 phút hoặc dừng lại — thường bạn sẽ tiếp tục.",
        ],
    },
    {
        "fc_id": "grow-3",
        "slug": "thoi-so-sanh-mang-xa-hoi-xay-nen-mong-dai-han",
        "title": "Thôi so sánh trên mạng xã hội — So với chính mình 30 ngày trước",
        "h1": "Hệ điều hành tư duy: Tách khỏi thiên kiến so sánh xã hội",
        "category": "growth",
        "summary": "Chuyển hệ quy chiếu khỏi thành tích hào nhoáng của người khác trên mạng xã hội về đường cong tiến bộ thật của bản thân qua từng chu kỳ 30 ngày.",
        "identity": "Tôi đang xây nền móng dài hạn, không đua theo tiếng ồn ngắn hạn.",
        "mistake": "Thấy người khác khoe thành tích nhanh trên mạng xã hội là hoang mang tự ti, bỏ dở nhịp của mình.",
        "switch": "Phép so sánh duy nhất có nghĩa là tôi hôm nay so với tôi 30 ngày trước.",
        "micro": "Tắt tab mạng xã hội / mute nhóm chat 8 tiếng và quay lại hoàn thành 1 khối Deep Work 45 phút.",
        "steps": [
            "Ẩn bảng tin hoặc giới hạn thời gian mạng xã hội xuống 15 phút/ngày.",
            "Lưu bằng chứng tiến bộ của chính mình (ghi chú, ảnh, nhật ký 30 ngày).",
            "Mỗi lần thấy so sánh nổi lên: đóng app ngay và làm 1 hành động nhỏ cho mục tiêu dài hạn.",
            "Cuối tháng đánh giá dựa trên chuỗi ngày thực hiện, không dựa trên lượt thích.",
        ],
    },
    {
        "fc_id": "grow-4",
        "slug": "khong-bao-gio-bo-lo-2-ngay-lien-tiep-what-the-hell",
        "title": "Không bao giờ bỏ lỡ 2 ngày liền — Chặn What-the-Hell Effect",
        "h1": "Hệ điều hành tư duy: Luật tối thượng không đứt 2 ngày liên tiếp",
        "category": "growth",
        "summary": "Hiểu tâm lý 'đã lỡ 1 ngày thì bỏ luôn cả tuần' và cơ chế phục hồi 24 giờ giúp biến một vấp ngã đơn lẻ thành tai nạn vô hại.",
        "identity": "Tôi không đòi hỏi chuỗi hoàn hảo 365 ngày — tôi bảo vệ tuyệt đối việc không bỏ 2 ngày liền.",
        "mistake": "Lỡ 1 buổi tập hay 1 ngày học liền nảy sinh tâm lý 'thôi tuần này bỏ, thứ Hai làm lại'.",
        "switch": "Sai 1 nhịp là tai nạn, sai 2 nhịp liên tiếp là bắt đầu một thói quen xấu mới.",
        "micro": "Chốt giờ ngủ 21h30 tối nay và đặt lại đồ tập / sách ra trước ghế để chắc chắn ngày mai không nghỉ.",
        "steps": [
            "Bỏ tư duy 'reset thứ Hai': lịch trình bắt đầu lại ngay từ lượt tiếp theo.",
            "Khi lỡ 1 ngày, thực hiện phiên tối thiểu 5-10 phút vào ngày hôm sau.",
            "Không trách móc bản thân quá lâu — chỉ kiểm tra lại môi trường gây đứt chuỗi.",
            "Ghi rõ trên lịch số ngày chưa đứt 2 liên tiếp.",
        ],
    },
    {
        "fc_id": "grow-5",
        "slug": "tung-ban-nhap-hom-nay-cat-te-liet-phan-tich",
        "title": "Tung bản nháp hôm nay — Cắt Tê liệt phân tích (Analysis Paralysis)",
        "h1": "Hệ điều hành tư duy: Ngừng hoàn hảo hóa để bắt đầu thực hành",
        "category": "growth",
        "summary": "Hoàn hảo hóa là nỗi sợ thất bại đội lốt sự chỉn chu. Cách phá vỡ bằng nguyên tắc bản nháp 70% có thời hạn cứng.",
        "identity": "Tôi là người học qua thực thi và phản hồi thực tế, không xây lâu đài trong đầu.",
        "mistake": "Đọc thêm tài liệu, chỉnh sửa kế hoạch mãi mà chưa bắt tay làm bản nháp đầu tiên.",
        "switch": "Bản nháp được tung ra hôm nay luôn thắng phiên bản hoàn hảo còn nằm trong đầu.",
        "micro": "Đặt hẹn giờ 15 phút và xuất bản / nộp / thử nghiệm phiên bản thô đầu tiên ngay hôm nay.",
        "steps": [
            "Đặt giới hạn nghiên cứu tối đa 25% thời gian, 75% dành cho thực hành.",
            "Định nghĩa rõ 'đủ tốt để thử' (tiêu chí 70%) trước khi bắt tay.",
            "Gửi bản nháp cho 1 người hoặc tự chạy thử để lấy phản hồi thật.",
            "Sửa dựa trên dữ liệu thực tế thay vì tưởng tượng.",
        ],
    },
    {
        "fc_id": "grow-6",
        "slug": "3-phut-phan-tu-moi-dem-vong-lap-sieu-nhan-thuc",
        "title": "3 phút phản tư mỗi đêm — Vòng lặp siêu nhận thức",
        "h1": "Hệ điều hành tư duy: Nâng cấp phiên bản bằng 3 phút phản tư",
        "category": "growth",
        "summary": "Trải nghiệm không được nhìn lại sẽ trôi qua vô nghĩa; 3 phút tổng kết trước khi ngủ giúp củng cố trí tuệ và cập nhật bản sắc mới.",
        "identity": "Mỗi tối tôi là kỹ sư rà soát lại bản thân để lắp bản cập nhật nhỏ ngày mai.",
        "mistake": "Cuối ngày quá mệt nên bỏ qua nhìn lại và đi ngủ luôn để nhanh chóng.",
        "switch": "3 phút phản tư là cách tôi nâng cấp phiên bản mới cho Mindset OS mỗi đêm.",
        "micro": "Ghi 3 dòng trước khi ngủ: 1 điều giữ nhịp tốt, 1 ma sát gặp phải, 1 điều chỉnh nhỏ ngày mai.",
        "steps": [
            "Chuẩn bị sổ giấy và bút ngay cạnh giường ngủ.",
            "Trả lời đúng 3 câu hỏi: Giữ nhịp gì? Lệch nhịp ở đâu? Ngày mai sửa gì?",
            "Không viết dài quá 3 dòng để không tạo thêm ma sát.",
            "Đóng sổ và tắt đèn trước 22h00.",
        ],
    },
]


def build_glossary(terms: list[dict]) -> list[dict]:
    # Curate 12 core behavioral psychology topics from real glossary + flashcard terms
    selected = [
        {
            "term_key": "Quán tính giấc ngủ (Sleep Inertia)",
            "slug": "quan-tinh-giac-ngu-sleep-inertia",
            "title": "Quán tính giấc ngủ (Sleep Inertia) — Cách rút ngắn cơn mơ màng",
            "vc": "ngan_chan",
            "category": "Giấc ngủ & Thức dậy",
            "summary": "Quán tính giấc ngủ là độ trễ của não khi chuyển từ ngủ say sang tỉnh táo. Nằm yên hoặc mở điện thoại liền làm nó kéo dài; chuyển động cơ thể và ánh sáng mạnh giúp tan nhanh trong vài phút.",
            "howto": [
                "Đặt hai chân xuống sàn ngay trong 5 giây khi chuông reo",
                "Uống 200ml nước và đi rửa mặt nước mát/lạnh",
                "Bật đèn phòng sáng rõ và vận động nhẹ 2-3 phút",
            ],
            "faq": [
                ("Quán tính giấc ngủ kéo dài bao lâu?", "Thường 10-30 phút nếu nằm yên lướt điện thoại, nhưng rút ngắn còn 2-5 phút nếu bạn ngồi dậy, tiếp xúc ánh sáng và vận động thể chất."),
                ("Bấm Snooze có giúp giảm quán tính không?", "Không. Ngủ chồng 5-9 phút làm bạn rơi giữa chu kỳ ngủ mới, khiến quán tính giấc ngủ càng nặng hơn."),
            ],
        },
        {
            "term_key": "Chiết khấu quá mức (Hyperbolic Discounting)",
            "slug": "chiet-khau-qua-muc-hyperbolic-discounting",
            "title": "Chiết khấu quá mức (Hyperbolic Discounting) — Vì sao ta chọn 5 phút ngủ thêm",
            "vc": "ngan_chan",
            "category": "Ra quyết định",
            "summary": "Não người đánh giá phần thưởng trước mắt cao hơn rất nhiều so với lợi ích dài hạn. Đây là cơ chế đứng sau việc thỏa hiệp 5 phút ngủ thêm hoặc trả lời tin nhắn ngay thay vì làm việc sâu.",
            "howto": [
                "Loại bỏ lựa chọn tức thời khỏi tầm tay (để điện thoại xa giường)",
                "Chốt quyết định hôm trước thay vì thương lượng lúc mệt",
                "Biến hành động đúng thành phản xạ 3 giây không suy nghĩ",
            ],
            "faq": [
                ("Làm sao để não không chọn phần thưởng ngay lập tức?", "Tăng ma sát cho lựa chọn xấu và giảm ma sát cho lựa chọn tốt: đặt đồ tập sẵn cạnh cửa và tắt thông báo từ đêm hôm trước."),
                ("Có phải do thiếu ý chí không?", "Không hẳn. Đây là thiên lệch nhận thức phổ quát; ý chí cạn rất nhanh nếu phải đàm phán mỗi sáng, còn môi trường thì bảo vệ được liên tục."),
            ],
        },
        {
            "term_key": "Dư chấn chú ý (Attention Residue)",
            "slug": "du-chan-chu-y-attention-residue",
            "title": "Dư chấn chú ý (Attention Residue) — Vì sao 'liếc 5 giây' phá nát 20 phút tập trung",
            "vc": "ngan_chan",
            "category": "Tập trung sâu",
            "summary": "Khi chuyển đột ngột sang một thông báo chen ngang dù chỉ 5 giây, một phần năng lượng nhận thức vẫn bị mắc kẹt ở tác vụ cũ, khiến bạn mất từ 15-23 phút mới vào lại trạng thái làm việc sâu.",
            "howto": [
                "Úp điện thoại hoặc cất vào ngăn kéo khi làm Deep Work",
                "Không xem trước thông báo trên màn hình khóa",
                "Ghi ý nghĩ chợt lóe ra giấy nháp thay vì kiểm tra điện thoại",
            ],
            "faq": [
                ("Xem nhanh tin nhắn không trả lời có bị mất tập trung không?", "Có. Chỉ cần đọc nội dung là não vẫn xử lý ngầm và tạo dư chấn chú ý trong 15-23 phút tiếp theo."),
                ("Cách phục hồi sau khi bị ngắt quãng?", "Hít thở sâu 1 nhịp, đọc lại câu hoặc dòng việc vừa dừng và tiếp tục đúng 1 bước nhỏ thay vì cố nhớ toàn bộ mạch cũ."),
            ],
        },
        {
            "term_key": "Hiệu ứng dang dở (Zeigarnik Effect)",
            "slug": "hieu-ung-dang-do-zeigarnik-effect",
            "title": "Hiệu ứng dang dở (Zeigarnik Effect) — Vì sao dấu chấm đỏ luôn hút mắt",
            "vc": "ho_tro",
            "category": "Trí nhớ & Chú ý",
            "summary": "Não bộ khó chịu với các nhiệm vụ hoặc tin nhắn chưa hoàn tất. Nó giữ chúng trong bộ nhớ làm việc mãi cho đến khi được đóng lại hoặc lên lịch rõ ràng.",
            "howto": [
                "Viết 1 dòng 'Check lúc 11h30' ra giấy để đóng vòng lặp tạm thời",
                "Tắt huy hiệu chấm đỏ và thông báo trên màn hình khóa",
                "Mute nhóm chat không liên quan trong khung giờ tập trung",
            ],
            "faq": [
                ("Vì sao ghi ra giấy lại đỡ bứt rứt hơn?", "Vì khi não tin rằng việc đó đã được ghi nhớ ở nơi an toàn (giấy/lịch), nó nhả bớt bộ nhớ làm việc và ngừng nhắc bạn liên tục."),
                ("Có nên để tin nhắn chưa đọc qua đêm?", "Có nếu đó không phải cuộc gọi khẩn cấp. Ghi rõ khung giờ xử lý lô 11h30 giúp loại bỏ cảm giác dang dở khi đi ngủ."),
            ],
        },
        {
            "term_key": "Phản xạ chiều lòng (People-Pleasing)",
            "slug": "phan-xa-chieu-long-people-pleasing",
            "title": "Phản xạ chiều lòng (People-Pleasing) — Cắt cảm giác áy náy khi rep chậm",
            "vc": "ho_tro",
            "category": "Ranh giới giao tiếp",
            "summary": "Nỗi sợ bị đánh giá tiêu cực khiến bạn phản hồi ngay mọi lúc dù đang tập trung làm việc. Lâu dài nó giao quyền kiểm soát thời gian của bạn cho lịch trình người khác.",
            "howto": [
                "Chốt 2 khung giờ xử lý tin nhắn cố định (ví dụ 11h30 và 17h30)",
                "Không xin lỗi dài dòng vì đã làm việc nghiêm túc",
                "Trả lời ngắn, rõ nội dung và đặt ranh giới bình thản",
            ],
            "faq": [
                ("Trả lời chậm có làm mất lòng người khác không?", "Nếu bạn phản hồi đúng hẹn, đầy đủ và rõ ràng trong khung giờ cố định, người trưởng thành tôn trọng chất lượng đó hơn sự trực chiến 24/7."),
                ("Nếu tin nhắn là việc gấp thật thì sao?", "Hãy nói rõ với đối tác từ đầu: tin nhắn chữ xử lý theo khung giờ, nếu khẩn cấp hãy gọi điện trực tiếp."),
            ],
        },
        {
            "term_key": "Củng cố ngắt quãng (Intermittent Reinforcement)",
            "slug": "cung-co-ngat-quang-intermittent-reinforcement",
            "title": "Củng cố ngắt quãng (Intermittent Reinforcement) — Cơ chế nghiện check điện thoại",
            "vc": "ho_tro",
            "category": "Hành vi thói quen",
            "summary": "Giống như máy đánh bạc, vì đôi lúc mở điện thoại có tin vui bất ngờ nên não tạo phản xạ móc máy ra kiểm tra liên tục, đặc biệt vào mỗi khoảng nghỉ ngắn.",
            "howto": [
                "Không mang điện thoại vào phòng gym hoặc bàn Deep Work",
                "Đứng dậy vươn vai, nhìn xa và thở chậm 5 nhịp giữa các hiệp",
                "Tắt mọi thông báo đẩy trừ cuộc gọi từ danh bạ ưu tiên",
            ],
            "faq": [
                ("Vì sao nghỉ giữa hiệp hay vô thức cầm điện thoại?", "Não đã quen cặp 'khoảng dừng = phần thưởng ngẫu nhiên'. Thay khoảng dừng bằng vận động thể chất 30 giây sẽ bẻ gãy phản xạ này."),
                ("Tắt chuông nhưng vẫn rung có sao không?", "Nên tắt luôn rung hoặc để chế độ Máy bay/Focus vì phản xạ tai và tay vẫn bị kích hoạt bởi tín hiệu rung."),
            ],
        },
        {
            "term_key": "Other People's Agenda",
            "slug": "other-peoples-agenda-lich-trinh-nguoi-khac",
            "title": "Other People's Agenda — Hộp thư là việc của người khác, không phải của mình",
            "vc": "ho_tro",
            "category": "Làm chủ thời gian",
            "summary": "Mỗi tin nhắn gửi đến là một mục trong danh sách ưu tiên của người gửi. Nếu bạn ngắt việc mình ngay lập tức để xử lý, bạn đang sống theo ưu tiên của họ.",
            "howto": [
                "Phân loại tin nhắn: khẩn cấp thật (gọi) vs chờ được (xử lý theo lô)",
                "Giữ vùng 4h-7h sáng độc quyền cho cơ thể và việc sâu",
                "Trả lời ngắn gọn vào 2 khung giờ cố định trong ngày",
            ],
            "faq": [
                ("Phân biệt khẩn cấp với quan trọng thế nào?", "Khẩn cấp thực sự hiếm khi bắt đầu bằng tin nhắn chữ nhắn lúc 4h30 sáng; người gửi sẽ gọi điện nếu thật sự cần ngay."),
                ("Làm sao xử lý tin nhắn công việc không bị trễ?", "Batching 2 lần/ngày (11h30 và 17h30) vẫn kịp tiến độ bình thường nhưng bảo toàn được 4-6 tiếng tập trung sâu mỗi ngày."),
            ],
        },
        {
            "term_key": "Thung lũng thất vọng (Plateau of Latent Potential)",
            "slug": "thung-lung-that-vong-plateau-latent-potential",
            "title": "Thung lũng thất vọng (Plateau of Latent Potential) — Vì sao nỗ lực chưa thấy kết quả",
            "vc": "ho_tro",
            "category": "Lãi kép & Kiên trì",
            "summary": "Kết quả thay đổi thường trễ hơn nỗ lực rất lâu. Giai đoạn chưa thấy kết quả rõ rệt là lúc năng lượng đang tích tụ dưới bề mặt, không phải lúc nỗ lực vô nghĩa.",
            "howto": [
                "Đo lường sự xuất hiện theo chuỗi ngày, không chỉ đo kết quả tuần",
                "Kiên trì một khối lượng tối thiểu cố định mỗi ngày",
                "Nhìn lại mốc 30 ngày trước để thấy độ dốc thực tế",
            ],
            "faq": [
                ("Bao lâu mới thấy kết quả khi thay đổi thói quen?", "Nhiều thói quen có độ trễ 1-3 tháng trước khi bước sang điểm bùng nổ; duy trì nhịp nhỏ đều đặn thắng bùng nổ ngắn hạn."),
                ("Có nên đổi phương pháp khi thấy nhàm chán không?", "Chỉ tinh chỉnh sau khi đã giữ đủ chuỗi ngày; nhảy phương pháp liên tục làm bạn luôn kẹt ở phần dốc đầu tiên."),
            ],
        },
        {
            "term_key": "Năng lượng kích hoạt (Activation Energy)",
            "slug": "nang-luong-kich-hoat-activation-energy",
            "title": "Năng lượng kích hoạt (Activation Energy) — Phá trì hoãn bằng Luật 2 phút",
            "vc": "ho_tro",
            "category": "Hành động & Trì hoãn",
            "summary": "Trở ngại lớn nhất thường nằm ở khoảnh khắc chuyển từ trạng thái nghỉ sang bắt đầu, không phải khó khăn khi đang làm. Hạ ngưỡng bắt đầu xuống 2 phút giải quyết được 80% trì hoãn.",
            "howto": [
                "Chọn bước khởi động nhỏ đến mức không thể từ chối (mở file, viết 1 dòng)",
                "Đặt hẹn giờ đúng 2 phút để não không thấy bị áp lực nặng",
                "Dẹp các việc vặt đánh lạc hướng như dọn bàn hay kiểm tra thông báo",
            ],
            "faq": [
                ("Vì sao dọn dẹp hay lướt mạng lại khiến trì hoãn nặng hơn?", "Vì đó là trì hoãn trá hình: làm việc nhẹ để trốn tránh cảm giác khó chịu của việc lõi, khiến ma sát bắt đầu càng tăng."),
                ("Làm 2 phút xong dừng luôn có sao không?", "Không sao cả. Ngày đầu chỉ cần cài phản xạ chạm tay; thực tế sau 2 phút phần lớn mọi người đã vào guồng và tiếp tục dễ dàng."),
            ],
        },
        {
            "term_key": "Hiệu ứng mặc kệ (What-the-Hell Effect)",
            "slug": "hieu-ung-mac-ke-what-the-hell-effect",
            "title": "Hiệu ứng mặc kệ (What-the-Hell Effect) — Vì sao lỡ 1 ngày dễ bỏ luôn cả tuần",
            "vc": "ngan_chan",
            "category": "Duy trì thói quen",
            "summary": "Khi chuỗi hoàn hảo bị đứt dù chỉ một lần, não lập tức chuyển sang tư duy 'đằng nào cũng hỏng rồi' và buông luôn cả tuần. Luật không bỏ 2 ngày liên tiếp vô hiệu hóa hiệu ứng này.",
            "howto": [
                "Áp dụng luật tối thượng: Không bao giờ bỏ lỡ 2 ngày liên tiếp",
                "Ngày hôm sau chỉ cần phiên tối thiểu 5-10 phút là đủ nối lại chuỗi",
                "Bỏ ý niệm 'chờ thứ Hai tuần sau mới làm lại'",
            ],
            "faq": [
                ("Lỡ mất 1 buổi tập thì nên làm gì?", "Quay lại ngay hôm sau với phiên nhẹ 15-25 phút để bảo vệ bản sắc, không chờ tuần sau mới bắt đầu lại."),
                ("Vì sao chờ thứ Hai lại thất bại?", "Chờ một mốc thời gian mới tạo khoảng trống nhiều ngày để thói quen xấu tái lập, làm mất đà khởi đầu."),
            ],
        },
        {
            "term_key": "Tê liệt phân tích (Analysis Paralysis)",
            "slug": "te-liet-phan-tich-analysis-paralysis",
            "title": "Tê liệt phân tích (Analysis Paralysis) — Hoàn hảo hóa là nỗi sợ thất bại",
            "vc": "ngan_chan",
            "category": "Thực thi & Ra bản nháp",
            "summary": "Đọc thêm tài liệu, sửa kế hoạch liên tục mà chưa bắt tay làm khiến bạn có cảm giác an toàn giả tạo. Trong thực tế, mọi phản hồi hữu ích chỉ đến từ bản nháp đầu tiên.",
            "howto": [
                "Chốt ngân sách nghiên cứu tối đa 25%, dành 75% cho thử nghiệm",
                "Xuất bản / chạy thử bản nháp 70% đúng hạn hôm nay",
                "Dùng dữ liệu phản hồi thật để sửa thay vì tưởng tượng",
            ],
            "faq": [
                ("Làm sao biết kế hoạch đã đủ tốt để bắt đầu?", "Nếu kế hoạch đã trả lời được bước hành động đầu tiên hôm nay thì đã đủ. Phần chi tiết còn lại chỉ nên chỉnh qua thử nghiệm."),
                ("Bản nháp thô có làm giảm chất lượng không?", "Ngược lại, nó tạo đường cơ sở để cải tiến nhanh hơn nhiều so với một ý tưởng hoàn hảo nhưng không bao giờ được thử."),
            ],
        },
        {
            "term_key": "Deep Work",
            "slug": "deep-work-lam-viec-sau",
            "title": "Deep Work (Làm việc sâu) — Tạo giá trị khó sao chép trong 60-90 phút",
            "vc": "ho_tro",
            "category": "Năng suất tập trung",
            "summary": "Deep Work là trạng thái tập trung không ngắt quãng để tạo kết quả chất lượng cao. Nó đối lập với việc bận rộn phản hồi tin nhắn lặt vặt cả ngày.",
            "howto": [
                "Khóa 1 khung giờ cố định 60-90 phút không thông báo",
                "Đặt điện thoại ngoài phòng hoặc trong ngăn kéo",
                "Chuẩn bị giấy nháp để ghi nhanh ý nghĩ vãng lai thay vì mở trình duyệt",
            ],
            "faq": [
                ("Có cần tập Deep Work mỗi ngày không?", "Nên có ít nhất 1 khối 60 phút mỗi ngày cho việc lõi; nếu mới bắt đầu, thử 25 phút rồi tăng dần lên 90 phút."),
                ("Làm sao tránh cảm giác bỏ lỡ tin nhắn trong lúc làm việc sâu?", "Hãy chấm dứt dự án tập trung trước khi mở hộp thư theo giao thức: kiểm tra tin nhắn và trả lời trong một khối cố định."),
            ],
        },
    ]
    # Fill exact explanations from actual source glossary if present
    by_term = {t["term"]: t for t in terms}
    out = []
    for item in selected:
        src = by_term.get(item["term_key"])
        if src and src.get("explain"):
            item["source_explain"] = src["explain"]
            item["source_name"] = src.get("source", "")
        else:
            item["source_explain"] = item["summary"]
            item["source_name"] = "Mindset OS Suite"
        out.append(item)
    return out


def build_css() -> str:
    return """/* Mindset OS Suite — SEO static pages stylesheet (Apple iOS HIG) */
:root {
  --bg-app: #F5F5F7;
  --bg-card: #FFFFFF;
  --bg-subtle: #F2F2F7;
  --bg-glass: rgba(245, 245, 247, 0.84);
  --text-primary: #1D1D1F;
  --text-secondary: #6E6E73;
  --text-tertiary: #86868B;
  --border-subtle: rgba(0, 0, 0, 0.07);
  --border-strong: rgba(0, 0, 0, 0.13);
  --accent: #007AFF;
  --accent-soft: rgba(0, 122, 255, 0.10);
  --green: #248A3D;
  --green-soft: rgba(52, 199, 89, 0.13);
  --red: #D70015;
  --red-soft: rgba(255, 59, 48, 0.10);
  --amber: #C93400;
  --amber-soft: rgba(255, 149, 0, 0.13);
  --shadow-card: 0 4px 22px rgba(0, 0, 0, 0.045), 0 1px 2px rgba(0, 0, 0, 0.03);
  --radius-card: 22px;
  --radius-inner: 14px;
}
[data-theme="dark"] {
  --bg-app: #000000;
  --bg-card: #1C1C1E;
  --bg-subtle: #2C2C2E;
  --bg-glass: rgba(18, 18, 20, 0.84);
  --text-primary: #F5F5F7;
  --text-secondary: #A1A1A6;
  --text-tertiary: #8E8E93;
  --border-subtle: rgba(255, 255, 255, 0.09);
  --border-strong: rgba(255, 255, 255, 0.16);
  --accent: #0A84FF;
  --accent-soft: rgba(10, 132, 255, 0.18);
  --green: #30D158;
  --green-soft: rgba(48, 209, 88, 0.16);
  --red: #FF453A;
  --red-soft: rgba(255, 69, 58, 0.15);
  --amber: #FF9F0A;
  --amber-soft: rgba(255, 159, 10, 0.16);
  --shadow-card: 0 8px 32px rgba(0, 0, 0, 0.48);
}
* { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0;
  background-color: var(--bg-app); color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  line-height: 1.6;
  transition: background-color 0.25s ease, color 0.25s ease;
}
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.ios-topbar {
  position: sticky; top: 0; z-index: 50;
  background: var(--bg-glass);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 1px solid var(--border-subtle);
}
.topbar-inner {
  max-width: 1080px; margin: 0 auto; padding: 12px 20px;
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
}
.brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: inherit; min-width: 0; }
.brand img { width: 34px; height: 34px; border-radius: 9px; flex-shrink: 0; }
.brand-title { display: block; font-size: 15.5px; font-weight: 700; letter-spacing: -0.015em; color: var(--text-primary); line-height: 1.2; }
.brand-sub { display: block; font-size: 11.5px; color: var(--text-secondary); }
.top-nav { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.nav-link {
  padding: 6px 11px; border-radius: 10px; font-size: 13px; font-weight: 600;
  color: var(--text-secondary); text-decoration: none; white-space: nowrap;
}
.nav-link:hover { background: var(--bg-subtle); color: var(--text-primary); text-decoration: none; }
.nav-link.active { background: var(--accent-soft); color: var(--accent); }
.ios-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 9px 16px; border-radius: 12px; font-size: 14px; font-weight: 600;
  border: 1px solid var(--border-subtle); background: var(--bg-card); color: var(--text-primary);
  cursor: pointer; text-decoration: none; transition: all 0.16s ease;
}
.ios-btn.small { padding: 6px 11px; font-size: 12.5px; }
.ios-btn.primary { background: var(--accent); color: #FFFFFF; border-color: transparent; }
.ios-btn.primary:hover { opacity: 0.92; text-decoration: none; }
.ios-btn:hover { border-color: var(--accent); text-decoration: none; }
main.page-wrap { max-width: 1080px; margin: 0 auto; padding: 26px 20px 64px; }
.breadcrumb { font-size: 13px; color: var(--text-secondary); margin-bottom: 18px; display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
.breadcrumb a { color: var(--text-secondary); }
.breadcrumb a:hover { color: var(--accent); }
.crumb-sep { color: var(--text-tertiary); }
.crumb-cur { color: var(--text-primary); font-weight: 600; }
.hero-card {
  background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 26px;
  padding: 28px 30px; box-shadow: var(--shadow-card); margin-bottom: 24px;
}
.eyebrow {
  display: inline-block; font-size: 11.5px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.08em; padding: 5px 11px; border-radius: 999px;
  background: var(--accent-soft); color: var(--accent); margin-bottom: 12px;
}
.eyebrow.green { background: var(--green-soft); color: var(--green); }
.eyebrow.red { background: var(--red-soft); color: var(--red); }
.eyebrow.amber { background: var(--amber-soft); color: var(--amber); }
h1 { font-size: clamp(1.5rem, 2.8vw, 2.15rem); line-height: 1.22; letter-spacing: -0.025em; margin: 0 0 12px; font-weight: 800; }
h2 { font-size: 1.25rem; line-height: 1.3; letter-spacing: -0.015em; margin: 26px 0 12px; font-weight: 700; }
h3 { font-size: 1.05rem; margin: 16px 0 8px; font-weight: 700; }
p.lead { font-size: 16.5px; color: var(--text-secondary); margin: 0; max-width: 760px; }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.card {
  background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-card);
  padding: 20px 22px; box-shadow: var(--shadow-card);
}
.subcard {
  background: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: var(--radius-inner);
  padding: 14px 16px;
}
.label { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; margin-bottom: 6px; }
.label.blue { color: var(--accent); }
.label.red { color: var(--red); }
.label.green { color: var(--green); }
.label.amber { color: var(--amber); }
.muted { color: var(--text-secondary); }
.small { font-size: 13px; }
.tag {
  display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px;
  font-size: 12px; font-weight: 600; background: var(--bg-subtle); color: var(--text-secondary);
  border: 1px solid var(--border-subtle); margin: 0 6px 6px 0;
}
.tag.blue { background: var(--accent-soft); color: var(--accent); border-color: transparent; }
.tag.green { background: var(--green-soft); color: var(--green); border-color: transparent; }
.tag.red { background: var(--red-soft); color: var(--red); border-color: transparent; }
.pill-bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 0; }
.list-clean { list-style: none; padding: 0; margin: 0; }
.list-clean li { padding: 10px 0; border-bottom: 1px solid var(--border-subtle); display: flex; gap: 10px; align-items: flex-start; }
.list-clean li:last-child { border-bottom: none; }
.num-badge {
  width: 24px; height: 24px; border-radius: 8px; flex-shrink: 0; margin-top: 2px;
  background: var(--accent-soft); color: var(--accent); font-size: 12px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center;
}
.cta-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
.faq-item { border-bottom: 1px solid var(--border-subtle); padding: 14px 0; }
.faq-item:last-child { border-bottom: none; padding-bottom: 0; }
.faq-q { font-weight: 700; font-size: 15.5px; margin-bottom: 6px; }
.faq-a { color: var(--text-secondary); font-size: 14.5px; margin: 0; }
.search-input {
  width: 100%; padding: 12px 15px; border-radius: 14px; border: 1px solid var(--border-strong);
  background: var(--bg-card); color: var(--text-primary); font-size: 15px; outline: none;
}
.search-input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.link-card {
  display: block; text-decoration: none; color: inherit;
  background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 18px;
  padding: 16px 18px; box-shadow: var(--shadow-card); transition: transform 0.16s ease, border-color 0.16s ease;
}
.link-card:hover { transform: translateY(-2px); border-color: var(--accent); text-decoration: none; }
.link-card h3 { margin: 6px 0 6px; font-size: 15.5px; color: var(--text-primary); }
.link-card p { margin: 0; font-size: 13.5px; color: var(--text-secondary); }
.section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 28px 0 12px; }
.section-head h2 { margin: 0; }
.site-footer { border-top: 1px solid var(--border-subtle); padding: 28px 20px 44px; background: var(--bg-card); }
.footer-inner { max-width: 1080px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 20px; }
.footer-brand { font-weight: 700; font-size: 14.5px; margin-bottom: 4px; }
.footer-desc { font-size: 13px; color: var(--text-secondary); margin: 0; max-width: 520px; }
.footer-links { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; font-size: 13px; font-weight: 600; }
.quote-box {
  border-left: 4px solid var(--accent); padding: 14px 18px; border-radius: 0 16px 16px 0;
  background: var(--accent-soft); font-size: 16px; font-weight: 600; margin: 14px 0;
}
@media (max-width: 820px) {
  .grid-3, .grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .top-nav { display: none; }
}
@media (max-width: 600px) {
  .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
  .hero-card { padding: 20px 18px; }
}
"""


def build_theme_js() -> str:
    return """(function(){
  document.documentElement.setAttribute("data-theme", "dark");
})();
"""


def write_page(rel_path: str, html_text: str) -> None:
    target = PUBLIC / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html_text, encoding="utf-8")


def render_faq_html(faq: list[tuple[str, str]]) -> str:
    if not faq:
        return ""
    items = []
    for q, a in faq:
        items.append(f'<div class="faq-item"><div class="faq-q">{esc(q)}</div><p class="faq-a">{esc(a)}</p></div>')
    return '<section class="card" style="margin-top:24px;"><h2 style="margin-top:0;">Câu hỏi thường gặp</h2>' + "".join(items) + "</section>"


def generate() -> None:
    blueprints = load_blueprints()
    flashcards = load_flashcards()
    static_bp = load_static_blueprint()
    terms = extract_terms(blueprints, flashcards, static_bp)
    glossary = build_glossary(terms)

    # Static SEO CSS & theme JS (dark Lovable unified palette)
    (PUBLIC / "seo-pages.css").write_text(build_css(), encoding="utf-8")
    (PUBLIC / "seo-theme.js").write_text(build_theme_js(), encoding="utf-8")

    # Upgraded PWA manifest (Lovable dark theme)
    manifest = {
        "name": "Mindset OS Suite — Hệ điều hành Tư duy & Hành động",
        "short_name": "Mindset OS",
        "description": "Nền tảng Thẻ Tư Duy 5 lớp, 18 flashcards kích hoạt hành động, 7 ngày cài đặt và Trợ lý AI Mini theo ngữ cảnh trang.",
        "start_url": "./index.html",
        "scope": "./",
        "display": "standalone",
        "background_color": "#100b18",
        "theme_color": "#1d4ed8",
        "lang": "vi",
        "icons": [
            {"src": "./icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any maskable"},
            {"src": "./icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": "./icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"},
        ],
    }
    (PUBLIC / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    urls: list[tuple[str, str, str]] = []  # (loc, priority, changefreq)

    urls.append((f"{DOMAIN}/", "1.0", "weekly"))
    urls.append((f"{DOMAIN}/mindset-os.html", "0.9", "weekly"))
    urls.append((f"{DOMAIN}/mindset-flashcards.html", "0.9", "weekly"))
    urls.append((f"{DOMAIN}/studio.html", "0.9", "weekly"))
    urls.append((f"{DOMAIN}/dashboard.html", "0.95", "weekly"))
    urls.append((f"{DOMAIN}/hub.html", "0.9", "weekly"))
    urls.append((f"{DOMAIN}/gioi-thieu/", "0.8", "monthly"))
    urls.append((f"{DOMAIN}/mindset-os-5-lop/", "0.9", "monthly"))
    urls.append((f"{DOMAIN}/flashcards-kich-hoat-hanh-dong/", "0.9", "monthly"))
    urls.append((f"{DOMAIN}/ai-studio/", "0.9", "monthly"))
    urls.append((f"{DOMAIN}/cam-nang/", "0.9", "weekly"))
    urls.append((f"{DOMAIN}/tu-dien-tam-ly/", "0.8", "weekly"))

    # ------------------------------------------------------------------
    # 1) Hub pages: gioi-thieu, mindset-os-5-lop, flashcards-kich-hoat-hanh-dong, ai-studio, cam-nang
    # ------------------------------------------------------------------
    p = "../"
    write_page(
        "gioi-thieu/index.html",
        base_head(
            title="Giới thiệu Mindset OS Suite — Hệ điều hành Tư duy & Hành động",
            description="Mindset OS Suite biến mục tiêu thành hệ điều hành tư duy 5 lớp: Thế giới quan lõi, Hành trình 4 chặng 24h, Độc thoại nội tâm, Phòng tập ma sát và Giao thức 7 ngày.",
            keywords="Mindset OS Suite, hệ điều hành tư duy, thẻ tư duy, phát triển bản thân, thói quen kỷ luật, tâm lý hành vi, Hoàng Dương",
            canonical=f"{DOMAIN}/gioi-thieu/",
            prefix=p,
            og_image=f"{DOMAIN}/og-cover.png",
            extra_ld=[
                {
                    "@type": "WebApplication",
                    "@id": f"{DOMAIN}/#app",
                    "name": "Mindset OS Suite",
                    "url": f"{DOMAIN}/",
                    "applicationCategory": "EducationalApplication",
                    "operatingSystem": "Web Browser",
                    "inLanguage": "vi-VN",
                    "offers": {"@type": "Offer", "price": "0", "priceCurrency": "VND"},
                    "featureList": [
                        "Mindset OS 5 tầng tư duy và hành động",
                        "Bản đồ hành trình 4 chặng 24 giờ",
                        "Bộ giải mã 6 độc thoại nội tâm",
                        "Phòng tập dượt ma sát chấm điểm",
                        "Giao thức cài đặt 7 ngày",
                        "18 thẻ flashcards 2 mặt toàn màn hình",
                        "AI Studio sinh Mindset OS bằng DeepSeek v4.1 Flash",
                        "AI Dashboard nhập prompt tạo nội dung & chuyển thành Thẻ Tư Duy",
                        "Trợ lý AI Mini đọc ngữ cảnh trang hiện tại",
                    ],
                },
                breadcrumb_ld([
                    ("Trang chủ", f"{DOMAIN}/"),
                    ("Giới thiệu", f"{DOMAIN}/gioi-thieu/"),
                ]),
            ],
            faq=[
                ("Mindset OS Suite là gì?", "Là bộ web app tiếng Việt giúp bóc tách một mục tiêu, thói quen hoặc hình mẫu thành 5 lớp thế giới quan tư duy và hành động, kết hợp Thẻ Tư Duy, 18 flashcards, AI Studio sinh bộ mới bằng DeepSeek và AI Dashboard kiểu Lovable."),
                ("Tôi có cần tài khoản hay trả phí không?", "Không. Các bộ mẫu, Thẻ Tư Duy, flashcards và tiến độ được lưu ngay trên trình duyệt (localStorage), hoạt động cả khi ngoại tuyến qua PWA."),
            ],
        )
        + render_nav(p, "")
        + '<main class="page-wrap">'
        + render_breadcrumb([("Trang chủ", p + "index.html"), ("Giới thiệu", "#")])
        + '<section class="hero-card"><span class="eyebrow">Giới thiệu hệ sinh thái</span>'
        + '<h1>Mindset OS Suite — Bóc tách thế giới quan tư duy thay vì gồng ý chí</h1>'
        + '<p class="lead">Phần lớn người ta bỏ cuộc vì chỉ chép hành động bề nổi (đặt báo thức, mua thẻ gym) mà bỏ qua cách một người làm chủ thực sự suy nghĩ trước, trong và sau khoảnh khắc ma sát. Mindset OS Suite chuẩn hóa điều đó thành 3 phân hệ và 1 cẩm nang tri thức tĩnh dễ tra cứu.</p>'
        + '<div class="pill-bar"><span class="tag blue">5 lớp tư duy</span><span class="tag green">18 Flashcards 3D</span><span class="tag blue">AI Studio DeepSeek</span><span class="tag red">Trợ lý AI Mini</span><span class="tag">PWA Offline</span></div>'
        + '<div class="cta-row"><a class="ios-btn primary" href="' + p + 'mindset-os.html">Mở Mindset OS 5 lớp</a><a class="ios-btn" href="' + p + 'mindset-flashcards.html">Luyện 18 Flashcards</a><a class="ios-btn" href="' + p + 'studio.html">Mở AI Studio</a></div></section>'
        + '<div class="grid-3">'
        + '<article class="card"><div class="label blue">Phân hệ 01</div><h2 style="margin-top:0;">Mindset OS 5 Lớp</h2><p class="muted small">Mổ xẻ bất kỳ mục tiêu nào thành Thế giới quan lõi, Hành trình 4 chặng 24h, Độc thoại nội tâm, Phòng tập ma sát chấm điểm và Checklist 7 ngày.</p><p><a href="' + p + 'mindset-os-5-lop/">Tìm hiểu chi tiết →</a></p></article>'
        + '<article class="card"><div class="label green">Phân hệ 02</div><h2 style="margin-top:0;">18 Flashcards</h2><p class="muted small">18 thẻ 2 mặt theo 3 trụ cột GYM 4H SÁNG, ĐỘC LẬP TIN NHẮN và PHÁT TRIỂN LIÊN TỤC, hỗ trợ toàn màn hình và Auto-Flow 4s/6s/10s.</p><p><a href="' + p + 'flashcards-kich-hoat-hanh-dong/">Xem lộ trình Flashcards →</a></p></article>'
        + '<article class="card"><div class="label red">Phân hệ 03</div><h2 style="margin-top:0;">AI Studio &amp; AI Mini</h2><p class="muted small">Nhập bất kỳ hình mẫu để DeepSeek v4.1 Flash bóc tách trọn bộ JSON 5 lớp qua Cloudflare Worker 24/7, kèm nút AI Mini hỏi đáp ngay theo ngữ cảnh trang.</p><p><a href="' + p + 'ai-studio/">Khám phá AI Studio →</a></p></article>'
        + '</div>'
        + '<section class="card" style="margin-top:24px;"><h2 style="margin-top:0;">Triết lý cốt lõi: 4 chặng quyết định kết quả</h2>'
        + '<ul class="list-clean">'
        + '<li><span class="num-badge">1</span><div><strong>Thiết lập từ trước (Pre-Action):</strong> Chiến thắng 4h sáng được quyết định từ 21h30 tối hôm trước qua ánh sáng, soạn đồ và khoảng cách với điện thoại.</div></li>'
        + '<li><span class="num-badge">2</span><div><strong>Điểm bùng phát ma sát (5 giây quyết định):</strong> Cắt đàm phán ngay ở 3-5 giây đầu bằng hành động cơ thể thay vì tranh luận với bản ngã đang mệt.</div></li>'
        + '<li><span class="num-badge">3</span><div><strong>Tự điều hướng trong lúc làm:</strong> Giữ tâm trí ở hiệp tạ hoặc dòng việc hiện tại, ghi nhiễu vãng lai ra giấy nháp.</div></li>'
        + '<li><span class="num-badge">4</span><div><strong>Neo bản sắc sau hành động:</strong> Ghi nhận quyền làm chủ và tách hộp thư khỏi khung giờ bảo vệ bản sắc.</div></li>'
        + '</ul></section>'
        + '<section class="card" style="margin-top:24px;"><h2 style="margin-top:0;">Khám phá thêm</h2><div class="grid-3"><a class="link-card" href="' + p + 'mindset-os-5-lop/"><h3>Kiến trúc 5 lớp Mindset OS</h3><p>Giải phẫu từng tầng lý thuyết và thực hành.</p></a><a class="link-card" href="' + p + 'hub.html"><h3>Cẩm nang &amp; Tra cứu thẻ</h3><p>Tìm nhanh 18 thẻ flashcards, 18 chủ đề tư duy và 12 thuật ngữ tâm lý.</p></a><a class="link-card" href="' + p + 'index.html"><h3>Về trang chủ Suite</h3><p>Theo dõi tiến độ 7 ngày và số thẻ đã thấm.</p></a></div></section>'
        + render_faq_html([
            ("Mindset OS Suite là gì?", "Là bộ web app tiếng Việt giúp bóc tách một mục tiêu, thói quen hoặc hình mẫu thành 5 lớp thế giới quan tư duy và hành động, kết hợp Thẻ Tư Duy, 18 flashcards, AI Studio sinh bộ mới bằng DeepSeek và AI Dashboard kiểu Lovable."),
            ("Tôi có cần tài khoản hay trả phí không?", "Không. Các bộ mẫu, Thẻ Tư Duy, flashcards và tiến độ được lưu ngay trên trình duyệt (localStorage), hoạt động cả khi ngoại tuyến qua PWA."),
        ])
        + '</main>'
        + render_footer(p)
        + '</body></html>',
    )

    write_page(
        "mindset-os-5-lop/index.html",
        base_head(
            title="Mindset OS 5 Lớp là gì? Kiến trúc 5 tầng tư duy chi tiết",
            description="Tìm hiểu chi tiết kiến trúc 5 lớp của Mindset OS: Thế giới quan lõi, Hành trình 4 chặng 24h, Bộ giải mã độc thoại nội tâm, Phòng tập ma sát chấm điểm và Giao thức cài đặt 7 ngày.",
            keywords="mindset os 5 lớp, thế giới quan lõi, reframing matrix, hành trình 4 chặng, độc thoại nội tâm, phòng tập ma sát, giao thức 7 ngày",
            canonical=f"{DOMAIN}/mindset-os-5-lop/",
            prefix=p,
            og_image=f"{DOMAIN}/og-mindset-os.png",
            extra_ld=[
                breadcrumb_ld([
                    ("Trang chủ", f"{DOMAIN}/"),
                    ("Mindset OS 5 lớp", f"{DOMAIN}/mindset-os-5-lop/"),
                ]),
                {
                    "@type": "Article",
                    "headline": "Mindset OS 5 Lớp là gì? Kiến trúc 5 tầng tư duy chi tiết",
                    "description": "Giải phẫu 5 tầng của một bộ Mindset OS hoàn chỉnh từ thế giới quan đến giao thức 7 ngày.",
                    "inLanguage": "vi-VN",
                    "author": {"@type": "Person", "name": "Hoàng Dương"},
                    "mainEntityOfPage": f"{DOMAIN}/mindset-os-5-lop/",
                },
            ],
            faq=[
                ("Một bộ Mindset OS gồm những lớp nào?", "Gồm 5 lớp: (1) Thế giới quan lõi gồm tuyên ngôn bản sắc, ma trận tái định khung và nguyên lý vận hành; (2) Hành trình 4 chặng 24h; (3) Bộ giải mã độc thoại nội tâm; (4) Phòng tập dượt ma sát; (5) Giao thức cài đặt 7 ngày."),
                ("Vì sao cần đủ 5 lớp thay vì chỉ đọc câu khích lệ?", "Câu khích lệ không xử lý được khoảnh khắc ma sát thực tế. Kiến trúc 5 lớp tách rõ nguyên lý, kịch bản hành động, phản xạ miệng lưỡi nội tâm và phản ứng tập dượt để cài vào môi trường."),
            ],
        )
        + render_nav(p, "")
        + '<main class="page-wrap">'
        + render_breadcrumb([("Trang chủ", p + "index.html"), ("Mindset OS 5 lớp", "#")])
        + '<section class="hero-card"><span class="eyebrow">Kiến trúc chi tiết</span>'
        + '<h1>Mindset OS 5 Lớp: Từ thế giới quan lõi đến phản xạ tự động 7 ngày</h1>'
        + '<p class="lead">Một hệ điều hành tư duy không phải danh sách động lực mà là bộ quy tắc chạy nền trước – trong – sau hành động, xử lý cảm giác ma sát tại khoảnh khắc yếu đuối nhất.</p>'
        + '<div class="cta-row"><a class="ios-btn primary" href="' + p + 'mindset-os.html">Mở bản tương tác 5 lớp</a><a class="ios-btn" href="' + p + 'hub.html">Tra cứu 18 chủ đề</a></div></section>'
        + '<div class="grid-2">'
        + '<article class="card"><span class="tag blue">Lớp 1</span><h2 style="margin-top:8px;">Thế giới quan lõi (Identity Kernel)</h2><p class="muted">Gồm Tuyên ngôn bản sắc, Ma trận tái định khung (Não mặc định vs. Não làm chủ kèm chú giải tâm lý) và 3-5 Nguyên lý vận hành ngầm.</p><p class="muted small">Mục tiêu: đổi hệ quy chiếu trước khi cố đổi hành động bề mặt.</p></article>'
        + '<article class="card"><span class="tag blue">Lớp 2</span><h2 style="margin-top:8px;">Hành trình 4 chặng 24 giờ</h2><p class="muted">Chặng 01 Thiết lập từ trước → Chặng 02 Điểm bùng phát ma sát (5 giây quyết định) → Chặng 03 Tự điều hướng trong lúc làm → Chặng 04 Neo bản sắc sau hành động.</p><p class="muted small">Mỗi chặng có Stage Inspector riêng gồm độc thoại, bẫy tâm lý, câu chuyển mạch và đòn bẩy môi trường.</p></article>'
        + '<article class="card"><span class="tag blue">Lớp 3</span><h2 style="margin-top:8px;">Bộ giải mã độc thoại nội tâm</h2><p class="muted">5-6 tình huống kích hoạt ma sát thực tế ánh xạ rõ: Tình huống → Vòng lặp bỏ cuộc → Câu lệnh chuyển mạch → Hành động vi mô 30 giây.</p><p class="muted small">Tách câu nói quen thuộc của bản ngã mệt ra khỏi sự thật khách quan.</p></article>'
        + '<article class="card"><span class="tag blue">Lớp 4</span><h2 style="margin-top:8px;">Phòng tập dượt ma sát</h2><p class="muted">4-5 kịch bản cám dỗ/lười biếng/áp lực sát thực tế. Bạn chọn phản ứng thường gặp nhất để hệ thống chấm điểm và giải thích cơ chế tâm lý phía sau.</p><p class="muted small">Tập trước phản xạ trong lúc bình tĩnh để lúc ma sát thật không cần dùng ý chí.</p></article>'
        + '<article class="card" style="grid-column:1/-1;"><span class="tag green">Lớp 5</span><h2 style="margin-top:8px;">Giao thức cài đặt tuyến tính 7 ngày</h2><p class="muted">Lộ trình 1 đường thẳng từ Ngày 1 đến Ngày 7 (không rẽ nhánh gây mệt mỏi quyết định), có checklist lưu tiến độ riêng cho từng bộ Mindset OS trong trình duyệt.</p></article>'
        + '</div>'
        + render_faq_html([
            ("Một bộ Mindset OS gồm những lớp nào?", "Gồm 5 lớp: (1) Thế giới quan lõi gồm tuyên ngôn bản sắc, ma trận tái định khung và nguyên lý vận hành; (2) Hành trình 4 chặng 24h; (3) Bộ giải mã độc thoại nội tâm; (4) Phòng tập dượt ma sát; (5) Giao thức cài đặt 7 ngày."),
            ("Vì sao cần đủ 5 lớp thay vì chỉ đọc câu khích lệ?", "Câu khích lệ không xử lý được khoảnh khắc ma sát thực tế. Kiến trúc 5 lớp tách rõ nguyên lý, kịch bản hành động, phản xạ miệng lưỡi nội tâm và phản ứng tập dượt để cài vào môi trường."),
        ])
        + '</main>' + render_footer(p) + '</body></html>',
    )

    write_page(
        "flashcards-kich-hoat-hanh-dong/index.html",
        base_head(
            title="18 Flashcards Tư Duy 2 Mặt — Gym 4h, Tin Nhắn & Phát Triển",
            description="Bộ 18 thẻ flashcards 2 mặt chia 3 trụ cột Gym 4h sáng, Độc lập tin nhắn và Phát triển liên tục. Mỗi thẻ ánh xạ kích hoạt, cơ chế tâm lý, câu chuyển mạch và hành động 30 giây.",
            keywords="flashcards kích hoạt hành động, thẻ tư duy 2 mặt, thói quen kỷ luật, độc lập tin nhắn, gym 4h sáng, phát triển bản thân",
            canonical=f"{DOMAIN}/flashcards-kich-hoat-hanh-dong/",
            prefix=p,
            og_image=f"{DOMAIN}/og-flashcards.png",
            extra_ld=[
                breadcrumb_ld([
                    ("Trang chủ", f"{DOMAIN}/"),
                    ("Flashcards kích hoạt hành động", f"{DOMAIN}/flashcards-kich-hoat-hanh-dong/"),
                ]),
            ],
            faq=[
                ("18 Flashcards Tư Duy chia theo những trụ cột nào?", "Gồm 3 trụ cột, mỗi trụ cột 6 thẻ: Gym 4h sáng, Độc lập tin nhắn và Phát triển liên tục, hỗ trợ chế độ toàn màn hình và Auto-Flow 4s/6s/10s."),
                ("Tiến độ đã thấm của Flashcards lưu ở đâu?", "Tiến độ đánh dấu đã thấm từng thẻ được lưu tự động trong localStorage của trình duyệt và đồng bộ với badge trên trang chủ."),
            ],
        )
        + render_nav(p, "")
        + '<main class="page-wrap">'
        + render_breadcrumb([("Trang chủ", p + "index.html"), ("Flashcards kích hoạt hành động", "#")])
        + '<section class="hero-card"><span class="eyebrow green">Phân hệ 02 · 18 thẻ 2 mặt</span>'
        + '<h1>18 Flashcards Kích Hoạt Hành Động theo 3 trụ cột</h1>'
        + '<p class="lead">Mỗi thẻ là một khoảnh khắc ma sát cụ thể, giúp bạn nhớ ngay câu chuyển mạch và hành động vi mô 30 giây thay vì đọc lý thuyết dài dòng.</p>'
        + '<div class="cta-row"><a class="ios-btn primary" href="' + p + 'mindset-flashcards.html">Luyện Flashcards toàn màn hình</a><a class="ios-btn" href="' + p + 'hub.html">Tra cứu 18 thẻ dạng bài viết</a></div></section>'
        + '<div class="grid-3">'
        + '<article class="card"><span class="tag green">6 thẻ</span><h2 style="margin-top:8px;">Gym 4h Sáng</h2><p class="muted small">Xử lý chuông 3h50, thời tiết xấu, nút Snooze, 2 hiệp tạ cuối, ngày lười cực độ và tái định khung đặc quyền.</p><p><a href="' + p + 'hub.html?cat=gym">Xem 6 thẻ Gym →</a></p></article>'
        + '<article class="card"><span class="tag green">6 thẻ</span><h2 style="margin-top:8px;">Độc Lập Tin Nhắn</h2><p class="muted small">Chặn Dư chấn chú ý, Phản xạ chiều lòng, FOMO nhóm chat, bị giục rep, check khoảng nghỉ và 21h30 đóng máy.</p><p><a href="' + p + 'hub.html?cat=message">Xem 6 thẻ Tin nhắn →</a></p></article>'
        + '<article class="card"><span class="tag green">6 thẻ</span><h2 style="margin-top:8px;">Phát Triển Liên Tục</h2><p class="muted small">Thung lũng thất vọng, Năng lượng kích hoạt 2 phút, thiên kiến so sánh, What-the-Hell Effect, Tê liệt phân tích và Phản tư 3 phút.</p><p><a href="' + p + 'hub.html?cat=growth">Xem 6 thẻ Phát triển →</a></p></article>'
        + '</div>'
        + '<section class="card" style="margin-top:24px;"><h2 style="margin-top:0;">Cấu trúc chuẩn của mỗi thẻ</h2>'
        + '<ul class="list-clean">'
        + '<li><span class="num-badge">1</span><div><strong>Tình huống kích hoạt &amp; độc thoại mặc định:</strong> Nhận diện đúng lời lẽ não đang lừa dối lúc mệt.</div></li>'
        + '<li><span class="num-badge">2</span><div><strong>Cơ chế tâm lý:</strong> Tên thuật ngữ và giải thích ngắn gọn để hiểu vì sao thói quen cũ tái diễn.</div></li>'
        + '<li><span class="num-badge">3</span><div><strong>Câu chuyển mạch &amp; hành động vi mô 30 giây:</strong> Một bước vật lý cụ thể làm ngay lập tức.</div></li>'
        + '<li><span class="num-badge">4</span><div><strong>Neo bản sắc &amp; tiến độ:</strong> Đánh dấu "đã thấm" để lưu trong trình duyệt và lật lại bằng Auto-Flow 4s/6s/10s.</div></li>'
        + '</ul></section>'
        + render_faq_html([
            ("18 Flashcards Tư Duy chia theo những trụ cột nào?", "Gồm 3 trụ cột, mỗi trụ cột 6 thẻ: Gym 4h sáng, Độc lập tin nhắn và Phát triển liên tục, hỗ trợ chế độ toàn màn hình và Auto-Flow 4s/6s/10s."),
            ("Tiến độ đã thấm của Flashcards lưu ở đâu?", "Tiến độ đánh dấu đã thấm từng thẻ được lưu tự động trong localStorage của trình duyệt và đồng bộ với badge trên trang chủ."),
        ])
        + '</main>' + render_footer(p) + '</body></html>',
    )

    write_page(
        "ai-studio/index.html",
        base_head(
            title="AI Studio — Bóc Tách Mục Tiêu 5 Lớp Bằng DeepSeek v4.1 Flash",
            description="Mindset OS Studio dùng OpenCode Go · DeepSeek v4.1 Flash qua Cloudflare Worker để sinh trọn bộ Mindset OS 5 lớp cho bất kỳ mục tiêu nào, kèm Trợ lý AI Mini đọc ngữ cảnh trang.",
            keywords="AI Studio, DeepSeek v4.1 Flash, OpenCode Go, Mindset OS Studio, trợ lý AI Mini, bóc tách mục tiêu bằng AI",
            canonical=f"{DOMAIN}/ai-studio/",
            prefix=p,
            og_image=f"{DOMAIN}/og-studio.png",
            extra_ld=[
                breadcrumb_ld([
                    ("Trang chủ", f"{DOMAIN}/"),
                    ("AI Studio", f"{DOMAIN}/ai-studio/"),
                ]),
            ],
            faq=[
                ("AI Studio dùng model nào và bảo mật khóa API ra sao?", "Hệ thống chỉ cho phép duy nhất model deepseek-v4.1-flash qua Cloudflare Worker trung gian (brand-ai-gateway). API key nằm ở Worker Secret phía máy chủ, không bao giờ gửi xuống trình duyệt hay ghi vào mã nguồn."),
                ("Trợ lý AI Mini hoạt động thế nào?", "AI Mini đọc trực tiếp nội dung phân hệ/thẻ đang mở trên trang (sau khi lọc dữ liệu nhạy cảm) để trả lời ngắn gọn theo ngữ cảnh thực chiến."),
            ],
        )
        + render_nav(p, "")
        + '<main class="page-wrap">'
        + render_breadcrumb([("Trang chủ", p + "index.html"), ("AI Studio", "#")])
        + '<section class="hero-card"><span class="eyebrow">Phân hệ 03 · AI Studio</span>'
        + '<h1>AI Studio: Bóc Tách Bất Kỳ Mục Tiêu Thành Mindset OS 5 Lớp</h1>'
        + '<p class="lead">Nhập một mục tiêu, thói quen hoặc hình mẫu (ví dụ: Người làm việc tập trung sâu, Người giao tiếp bình tĩnh khi bị phản bác) để DeepSeek v4.1 Flash sinh trọn bộ JSON chuẩn 5 lớp: thế giới quan, 4 chặng, độc thoại, tập dượt ma sát và 7 ngày cài đặt.</p>'
        + '<div class="cta-row"><a class="ios-btn primary" href="' + p + 'studio.html">Mở AI Studio ngay</a><a class="ios-btn" href="' + p + 'mindset-os.html">Xem bộ mẫu 5 lớp</a></div></section>'
        + '<div class="grid-2">'
        + '<article class="card"><div class="label blue">Tính năng cốt lõi</div><h2 style="margin-top:0;">Sinh bộ Mindset OS riêng qua Cloudflare Worker</h2><p class="muted">Gọi endpoint <code>/api/generate</code> trên <code>brand-ai-gateway</code> chạy 24/7, tự động bóc code fence, sửa JSON cứt cụt và chuẩn hóa về đúng schema trước khi lưu vào Studio.</p></article>'
        + '<article class="card"><div class="label blue">Trợ lý theo ngữ cảnh</div><h2 style="margin-top:0;">AI Mini đọc trực tiếp trang đang mở</h2><p class="muted">Nút AI Mini ở góc dưới bên phải đọc nội dung phân hệ hoặc thẻ flashcard hiện tại để gợi ý bước hành động, phân tích điểm mù hoặc ví dụ thực chiến hôm nay.</p></article>'
        + '<article class="card"><div class="label blue">Bảo mật &amp; kiểm soát</div><h2 style="margin-top:0;">Chỉ 1 model, giới hạn tần suất, CORS allowlist</h2><p class="muted small">Chặn cứng các model đốt quota (deepseek-v4.1-flash-fast, deepseek-v4-pro); chỉ cho phép <code>*.brand.io.vn</code>, GitHub Pages và localhost; giới hạn 25 yêu cầu/phút/IP.</p></article>'
        + '<article class="card"><div class="label blue">Nạp / Xuất &amp; Hook mở rộng</div><h2 style="margin-top:0;">Tự do sao lưu JSON hoặc gắn engine ngoài</h2><p class="muted small">Xuất/nhập bộ Mindset OS dạng JSON, hoặc gắn hàm tùy chỉnh qua <code>window.MINDSET_OS_ENGINE.setAIGenerator(...)</code> khi chạy cục bộ với Node.js.</p></article>'
        + '</div>'
        + render_faq_html([
            ("AI Studio dùng model nào và bảo mật khóa API ra sao?", "Hệ thống chỉ cho phép duy nhất model deepseek-v4.1-flash qua Cloudflare Worker trung gian (brand-ai-gateway). API key nằm ở Worker Secret phía máy chủ, không bao giờ gửi xuống trình duyệt hay ghi vào mã nguồn."),
            ("Trợ lý AI Mini hoạt động thế nào?", "AI Mini đọc trực tiếp nội dung phân hệ/thẻ đang mở trên trang (sau khi lọc dữ liệu nhạy cảm) để trả lời ngắn gọn theo ngữ cảnh thực chiến."),
        ])
        + '</main>' + render_footer(p) + '</body></html>',
    )

    write_page(
        "cam-nang/index.html",
        base_head(
            title="Cẩm Nang Hệ Điều Hành Tư Duy — 18 Chủ Đề, 3 Bản Đồ 5 Lớp",
            description="Cẩm nang đầy đủ về Mindset OS: 18 thẻ flashcards thành bài viết chi tiết, 3 bản đồ mẫu 5 lớp (dậy 4h, dậy 5h không mệt, tập gym bền bỉ) và 12 thuật ngữ tâm lý hành vi.",
            keywords="cẩm nang mindset os, hệ điều hành tư duy, flashcards thành bài viết, tâm lý hành vi thực chiến",
            canonical=f"{DOMAIN}/cam-nang/",
            prefix=p,
            og_image=f"{DOMAIN}/og-guide.png",
            extra_ld=[
                breadcrumb_ld([
                    ("Trang chủ", f"{DOMAIN}/"),
                    ("Cẩm nang", f"{DOMAIN}/cam-nang/"),
                ]),
            ],
            faq=[
                ("Cẩm nang Mindset OS gồm những danh mục nào?", "Gồm 3 bản đồ Mindset OS 5 lớp đầy đủ, 18 bài viết chủ đề được chuyển thể từ 18 thẻ flashcards và 12 thuật ngữ tâm lý hành vi thực chiến."),
                ("Tôi có thể tra cứu nhanh thay vì đọc từng bài không?", "Có. Mở trang Hub tra cứu (hub.html) để tìm kiếm tức thì theo từ khóa hoặc lọc theo flashcards, thuật ngữ tâm lý và bản đồ 5 lớp."),
            ],
        )
        + render_nav(p, "")
        + '<main class="page-wrap">'
        + render_breadcrumb([("Trang chủ", p + "index.html"), ("Cẩm nang", "#")])
        + '<section class="hero-card"><span class="eyebrow">Cẩm nang tri thức</span>'
        + '<h1>Cẩm Nang Hệ Điều Hành Tư Duy Thực Chiến</h1>'
        + '<p class="lead">Toàn bộ tri thức của Mindset OS Suite được hệ thống hóa thành các bài viết tĩnh dễ đọc, chuẩn SEO và có thể mở offline qua PWA.</p>'
        + '<div class="cta-row"><a class="ios-btn primary" href="' + p + 'hub.html">Mở trang tìm kiếm tổng hợp (Hub)</a><a class="ios-btn" href="' + p + 'tu-dien-tam-ly/">Từ điển 12 thuật ngữ tâm lý</a></div></section>'
        + '<div class="section-head"><h2>3 Bản đồ Mindset OS 5 lớp đầy đủ</h2><span class="muted small">Bóc tách trọn vẹn từ 3 bộ mẫu gốc</span></div>'
        + '<div class="grid-3">'
        + '<a class="link-card" href="' + p + 'he-dieu-hanh/day-som-4h-chong-thuong-luong/"><span class="tag blue">Người dậy lúc 4h sáng</span><h3>Người dậy lúc 4h sáng</h3><p>5 lớp đầy đủ: bản sắc, ma trận đổi hệ quy chiếu, hành trình 4 chặng, độc thoại và 7 ngày cài đặt.</p></a>'
        + '<a class="link-card" href="' + p + 'he-dieu-hanh/day-som-5h-khong-met/"><span class="tag blue">Ngủ trước · Dậy sau</span><h3>Dậy 5h Không Mệt — Hệ Điều Hành Giấc Ngủ</h3><p>Điểm neo ngược, chu kỳ 90 phút, nợ giấc ngủ và giao thức 7 ngày dậy sớm không kiệt sức.</p></a>'
        + '<a class="link-card" href="' + p + 'he-dieu-hanh/tap-gym-ben-bi/"><span class="tag blue">Rèn luyện thể chất</span><h3>Người tập gym bền bỉ</h3><p>Tách quyết định đi tập khỏi tập nặng, xóa ma sát chuẩn bị và luật không bỏ 2 buổi liền.</p></a>'
        + '</div>'
        + '<div class="section-head"><h2>18 Bài viết chủ đề (từ 18 Flashcards)</h2><span class="muted small">Đầy đủ 3 trụ cột</span></div>'
        + '<div class="grid-2">'
        + "".join(
            f'<a class="link-card" href="{p}tu-duy/{tp["slug"]}/"><span class="tag {("green" if tp["category"]=="gym" else "blue" if tp["category"]=="message" else "amber")}">{esc(CATEGORY_LABEL[tp["category"]])}</span><h3>{esc(tp["title"])}</h3><p>{esc(tp["summary"])}</p></a>'
            for tp in TOPIC_PROFILES
        )
        + '</div>'
        + '<div class="section-head"><h2>Từ điển 12 thuật ngữ tâm lý hành vi</h2></div><div class="grid-3">'
        + "".join(
            f'<a class="link-card" href="{p}tam-ly/{g["slug"]}/"><span class="tag">{esc(g["category"])}</span><h3>{esc(g["title"])}</h3><p>{esc(g["summary"])}</p></a>'
            for g in glossary
        )
        + '</div>'
        + render_faq_html([
            ("Cẩm nang Mindset OS gồm những danh mục nào?", "Gồm 3 bản đồ Mindset OS 5 lớp đầy đủ, 18 bài viết chủ đề được chuyển thể từ 18 thẻ flashcards và 12 thuật ngữ tâm lý hành vi thực chiến."),
            ("Tôi có thể tra cứu nhanh thay vì đọc từng bài không?", "Có. Mở trang Hub tra cứu (hub.html) để tìm kiếm tức thì theo từ khóa hoặc lọc theo flashcards, thuật ngữ tâm lý và bản đồ 5 lớp."),
        ])
        + '</main>' + render_footer(p) + '</body></html>',
    )

    # ------------------------------------------------------------------
    # 2) 3 Full Blueprint Static Breakdown Pages: he-dieu-hanh/<slug>/
    # ------------------------------------------------------------------
    bp_slugs = [
        ("4am-riser", "day-som-4h-chong-thuong-luong", "Người dậy lúc 4h sáng", "Bản đồ 5 lớp đầy đủ cho người sở hữu 2 giờ vàng tĩnh lặng trước khi thế giới thức giấc."),
        ("day-som-5h-ben-vung", "day-som-5h-khong-met", "Dậy 5h Không Mệt — Hệ Điều Hành Giấc Ngủ", "Ngủ trước để 5h sáng là điểm rơi tự nhiên, dựa trên chu kỳ 90 phút và điểm neo ngược."),
        ("consistent-gym", "tap-gym-ben-bi", "Người tập gym bền bỉ", "Xây bản sắc hiện diện đều đặn qua luật không bỏ 2 buổi liền và xóa ma sát khởi động."),
    ]
    bp_map = {bp["id"]: bp for bp in blueprints}
    for bp_id, slug, label, desc in bp_slugs:
        bp = bp_map[bp_id]
        pp = "../../"
        bp_url = f"{DOMAIN}/he-dieu-hanh/{slug}/"
        urls.append((bp_url, "0.85", "monthly"))
        faq = [
            (f"Bản sắc cốt lõi của '{bp['title']}' là gì?", bp["identity"]),
            (f"Hành trình 4 chặng của bộ này gồm những gì?", " ".join(f"Chặng {s['step']} ({s['name']}): {s['summary']}" for s in bp["stages"])),
        ]
        reframes_html = "".join(
            f'<div class="card"><h3 style="margin-top:0;">{esc(r["defaultView"])} → Hệ điều hành Master</h3>'
            f'<div class="subcard"><div class="label red">Não mặc định</div><p class="small" style="margin:0;">{esc(r["defaultView"])}</p></div>'
            f'<div class="subcard" style="margin-top:10px;"><div class="label blue">Não làm chủ</div><p class="small" style="margin:0;"><strong>{esc(r["masterView"])}</strong></p>'
            + (f'<p class="small muted" style="margin:8px 0 0;"><strong>{esc(r["term"])}:</strong> {esc(r["termExplain"])}</p>' if r.get("term") else "")
            + '</div></div>'
            for r in bp.get("reframes", [])
        )
        stages_html = "".join(
            f'<article class="card"><span class="tag blue">{esc(s["step"])} · {esc(s["time"])}</span><h3 style="margin:8px 0 4px;">{esc(s["name"])}</h3><p class="muted small">{esc(s["summary"])}</p>'
            f'<div class="subcard" style="margin-top:10px;"><div class="label blue">Độc thoại nội tâm</div><p class="small" style="margin:0;">“{esc(s["monologue"])}”</p></div>'
            f'<div class="subcard" style="margin-top:8px;"><div class="label red">Bẫy tâm lý &amp; Câu chuyển mạch</div><p class="small" style="margin:0;"><strong>{esc(s["trap"])}</strong> → {esc(s["mentalSwitch"])}</p>'
            + (f'<p class="small muted" style="margin:6px 0 0;">{esc(s["trapTerm"])}: {esc(s["trapExplain"])}</p>' if s.get("trapTerm") else "")
            + '</div>'
            f'<div class="subcard" style="margin-top:8px;"><div class="label green">Đòn bẩy môi trường</div><p class="small" style="margin:0;">{esc(s["envLever"])}</p></div>'
            '</article>'
            for s in bp.get("stages", [])
        )
        mono_html = "".join(
            f'<div class="card"><div class="label blue">Ma sát #{i+1}</div><h3 style="margin:4px 0 8px;">{esc(m["trigger"])}</h3>'
            f'<div class="subcard"><div class="label red">Vòng lặp bỏ cuộc</div><p class="small" style="margin:0;">{esc(m["fail"])}</p></div>'
            f'<div class="subcard" style="margin-top:8px;"><div class="label blue">Câu chuyển mạch</div><p class="small" style="margin:0;"><strong>{esc(m["master"])}</strong></p></div>'
            f'<p class="small muted" style="margin:8px 0 0;"><strong>Hành động 30 giây:</strong> {esc(m["action"])}</p></div>'
            for i, m in enumerate(bp.get("monologues", []))
        )
        proto_html = "".join(
            f'<li><span class="num-badge">{d["day"].replace("Ngày ", "")}</span><div><strong>{esc(d["day"])} — {esc(d["title"])}</strong><p class="small muted" style="margin:2px 0 0;">{esc(d["task"])}</p></div></li>'
            for d in bp.get("protocol", [])
        )
        write_page(
            f"he-dieu-hanh/{slug}/index.html",
            base_head(
                title=f"{bp['title']} — Bản Đồ Mindset OS 5 Lớp Đầy Đủ",
                description=(desc[:135] + "…") if len(desc) > 138 else desc + " Gồm ma trận tái định khung, hành trình 4 chặng 24h, độc thoại nội tâm và giao thức 7 ngày.",
                keywords=f"{bp['title']}, mindset os 5 lớp, thế giới quan tư duy, thói quen kỷ luật, 7 ngày cài đặt",
                canonical=bp_url,
                prefix=pp,
                og_image=f"{DOMAIN}/og-mindset-os.png",
                extra_ld=[
                    breadcrumb_ld([("Trang chủ", f"{DOMAIN}/"), ("Cẩm nang", f"{DOMAIN}/cam-nang/"), (bp["title"], bp_url)]),
                    {"@type": "Article", "headline": bp["title"], "description": desc, "inLanguage": "vi-VN", "author": {"@type": "Person", "name": "Hoàng Dương"}},
                ],
                faq=faq,
            )
            + render_nav(pp, "")
            + '<main class="page-wrap">'
            + render_breadcrumb([("Trang chủ", pp + "index.html"), ("Cẩm nang", pp + "cam-nang/"), (bp["title"], "#")])
            + f'<section class="hero-card"><span class="eyebrow">{esc(bp.get("badge", "Mindset OS 5 Lớp"))}</span><h1>{esc(bp["title"])}</h1><p class="lead">{esc(desc)}</p>'
            + f'<div class="quote-box">“{esc(bp["identity"])}”</div>'
            + f'<div class="cta-row"><a class="ios-btn primary" href="{pp}studio.html">Mở trong AI Studio</a><a class="ios-btn" href="{pp}mindset-os.html">Mở bản tương tác</a></div></section>'
            + '<div class="section-head"><h2>Lớp 1 — Thế giới quan lõi (Reframing Matrix)</h2></div>'
            + '<div class="grid-2">' + reframes_html + '</div>'
            + '<div class="section-head"><h2>Nguyên lý vận hành ngầm</h2></div>'
            + '<div class="card"><ul class="list-clean">' + "".join(f'<li><span class="num-badge">{i+1}</span><div><strong>{esc(p_item["title"])}</strong><p class="small muted" style="margin:2px 0 0;">{esc(p_item["desc"])}</p></div></li>' for i, p_item in enumerate(bp.get("principles", []))) + '</ul></div>'
            + '<div class="section-head"><h2>Lớp 2 — Hành trình 4 chặng 24 giờ</h2></div>'
            + '<div class="grid-2">' + stages_html + '</div>'
            + '<div class="section-head"><h2>Lớp 3 — Bộ giải mã độc thoại nội tâm</h2></div>'
            + '<div class="grid-2">' + mono_html + '</div>'
            + '<div class="section-head"><h2>Lớp 5 — Giao thức cài đặt 7 ngày</h2></div>'
            + '<div class="card"><ul class="list-clean">' + proto_html + '</ul></div>'
            + render_faq_html(faq)
            + '</main>' + render_footer(pp) + '</body></html>',
        )

    # ------------------------------------------------------------------
    # 3) 18 Flashcard / Topic Deep Pages: tu-duy/<slug>/index.html
    # ------------------------------------------------------------------
    fc_map = {c["id"]: c for c in flashcards}
    for tp in TOPIC_PROFILES:
        fc = fc_map.get(tp["fc_id"], {})
        pp = "../../"
        topic_url = f"{DOMAIN}/tu-duy/{tp['slug']}/"
        urls.append((topic_url, "0.8", "monthly"))
        cat_label = CATEGORY_LABEL.get(tp["category"], "Tư duy")
        col_cls = "green" if tp["category"] == "gym" else ("blue" if tp["category"] == "message" else "amber")
        faq = [
            (f"Vì sao dễ thất bại khi chỉ dựa vào ý chí ở chủ đề '{tp['title']}'?", f"Bởi vì {tp['mistake']} Lúc đó não đang tìm phương án dễ chịu nhất; cần dùng câu chuyển mạch: '{tp['switch']}'."),
            ("Hành động vi mô 30 giây hôm nay là gì?", tp["micro"]),
            ("Cơ chế tâm lý nền tảng của thẻ này là gì?", f"{fc.get('psychTerm', '')} — {fc.get('psychExplain', '')}".strip(" — ") or "Thay đổi hệ quy chiếu nhận thức và thiết kế đòn bẩy môi trường trước khi dựa vào ý chí."),
        ]
        steps_html = "".join(f'<li><span class="num-badge">{i+1}</span><div>{esc(st)}</div></li>' for i, st in enumerate(tp["steps"]))
        write_page(
            f"tu-duy/{tp['slug']}/index.html",
            base_head(
                title=tp['title'] if len(tp['title']) <= 65 else tp['title'][:62].rstrip(" —-") + "…",
                description=(tp["summary"] if len(tp["summary"]) >= 120 else tp["summary"] + " " + tp["micro"]),
                keywords=f"{tp['title']}, {cat_label}, tâm lý hành vi, mind set os, {fc.get('psychTerm', 'thói quen')}",
                canonical=topic_url,
                prefix=pp,
                og_image=f"{DOMAIN}/og-cover.png",
                extra_ld=[
                    breadcrumb_ld([("Trang chủ", f"{DOMAIN}/"), ("Cẩm nang", f"{DOMAIN}/cam-nang/"), (tp["title"], topic_url)]),
                    {"@type": "Article", "headline": tp["h1"], "description": tp["summary"], "inLanguage": "vi-VN", "author": {"@type": "Person", "name": "Hoàng Dương"}},
                ],
                faq=faq,
            )
            + render_nav(pp, "")
            + '<main class="page-wrap">'
            + render_breadcrumb([("Trang chủ", pp + "index.html"), ("Cẩm nang", pp + "cam-nang/"), (tp["title"], "#")])
            + f'<section class="hero-card"><span class="eyebrow {col_cls}">{esc(cat_label)}</span><h1>{esc(tp["h1"])}</h1><p class="lead">{esc(tp["summary"])}</p>'
            + f'<div class="quote-box">“{esc(tp["identity"])}”</div>'
            + f'<div class="cta-row"><a class="ios-btn primary" href="{pp}mindset-flashcards.html">Luyện thẻ này trong Flashcards</a><a class="ios-btn" href="{pp}hub.html">Xem tất cả chủ đề</a></div></section>'
            + '<div class="grid-2">'
            + f'<article class="card"><div class="label red">Vòng lặp bỏ cuộc thường gặp</div><p class="small" style="margin:8px 0 0;">{esc(tp["mistake"])}</p></article>'
            + f'<article class="card"><div class="label blue">Câu chuyển mạch tức thì</div><p class="small" style="margin:8px 0 0;"><strong>{esc(tp["switch"])}</strong></p></article>'
            + '</div>'
            + f'<section class="card" style="margin-top:16px;"><div class="label green">Hành động vi mô 30 giây</div><p class="small" style="margin:8px 0 0;">{esc(tp["micro"])}</p></section>'
            + '<section class="card" style="margin-top:16px;"><h2 style="margin-top:0;">Cơ chế tâm lý nền tảng</h2>'
            + f'<p class="small muted" style="margin:0;"><strong>{esc(fc.get("psychTerm", "Tái định khung nhận thức"))}:</strong> {esc(fc.get("psychExplain", "Thay đổi góc nhìn và môi trường để hành động đúng không cần dùng quá nhiều ý chí."))}</p></section>'
            + '<section class="card" style="margin-top:16px;"><h2 style="margin-top:0;">Giao thức áp dụng 4 bước</h2><ul class="list-clean">' + steps_html + '</ul></section>'
            + f'<section class="card" style="margin-top:16px;"><div class="label blue">Neo bản sắc sau hành động</div><p class="small" style="margin:8px 0 0;">{esc(fc.get("identityLock", tp["identity"]))}</p></section>'
            + render_faq_html(faq)
            + '</main>' + render_footer(pp) + '</body></html>',
        )

    # ------------------------------------------------------------------
    # 4) 12 Behavioral Psychology Glossary Pages: tam-ly/<slug>/index.html
    # ------------------------------------------------------------------
    for g in glossary:
        pp = "../../"
        g_url = f"{DOMAIN}/tam-ly/{g['slug']}/"
        urls.append((g_url, "0.78", "monthly"))
        howto_html = "".join(f'<li><span class="num-badge">{i+1}</span><div>{esc(h)}</div></li>' for i, h in enumerate(g["howto"]))
        write_page(
            f"tam-ly/{g['slug']}/index.html",
            base_head(
                title=(g['title'].split('—')[0].strip() + " — Tâm lý hành vi Mindset OS")[:65],
                description=g["summary"][:155].rstrip(" ,;") + ("" if len(g["summary"]) <= 155 else "…"),
                keywords=f"{g['title'].split('—')[0].strip()}, tâm lý hành vi, {g['category']}, mindset os, hiệu ứng tâm lý",
                canonical=g_url,
                prefix=pp,
                og_image=f"{DOMAIN}/og-guide.png",
                extra_ld=[
                    breadcrumb_ld([("Trang chủ", f"{DOMAIN}/"), ("Từ điển tâm lý", f"{DOMAIN}/tu-dien-tam-ly/"), (g["title"].split("—")[0].strip(), g_url)]),
                    {
                        "@type": "DefinedTerm",
                        "name": g["title"].split("—")[0].strip(),
                        "description": g["summary"],
                        "inDefinedTermSet": f"{DOMAIN}/tu-dien-tam-ly/",
                    },
                ],
                faq=g["faq"],
            )
            + render_nav(pp, "")
            + '<main class="page-wrap">'
            + render_breadcrumb([("Trang chủ", pp + "index.html"), ("Từ điển tâm lý", pp + "tu-dien-tam-ly/"), (g["title"].split("—")[0].strip(), "#")])
            + f'<section class="hero-card"><span class="eyebrow">{esc(g["category"])}</span><h1>{esc(g["title"])}</h1><p class="lead">{esc(g["summary"])}</p>'
            + f'<div class="cta-row"><a class="ios-btn primary" href="{pp}hub.html">Tra cứu thêm thuật ngữ &amp; thẻ</a><a class="ios-btn" href="{pp}mindset-os.html">Áp dụng trong Mindset OS</a></div></section>'
            + '<section class="card"><h2 style="margin-top:0;">Giải thích từ Mindset OS</h2><p class="small muted" style="margin:0 0 10px;">{esc(g.get("source_name", "Mindset OS Suite"))}</p>'
            + f'<p style="margin:0 0 12px;">{esc(g.get("source_explain", g["summary"]))}</p>'
            + f'<p class="small muted" style="margin:0;">{esc(g["summary"])}</p></section>'
            + '<section class="card" style="margin-top:16px;"><h2 style="margin-top:0;">Cách xử lý thực chiến 3 bước</h2><ul class="list-clean">' + howto_html + '</ul></section>'
            + render_faq_html(g["faq"])
            + '</main>' + render_footer(pp) + '</body></html>',
        )

    # ------------------------------------------------------------------
    # 5) Glossary hub: tu-dien-tam-ly/index.html
    # ------------------------------------------------------------------
    urls.append((f"{DOMAIN}/tu-dien-tam-ly/", "0.85", "weekly"))
    p = "../"
    write_page(
        "tu-dien-tam-ly/index.html",
        base_head(
            title="Từ Điển 12 Thuật Ngữ Tâm Lý Hành Vi Thực Chiến | Mindset OS",
            description="Tổng hợp 12 hiệu ứng tâm lý hành vi hay gặp nhất khi phá thói quen xấu và xây kỷ luật: Quán tính giấc ngủ, Dư chấn chú ý, Chiết khấu quá mức, Zeigarnik, What-the-Hell Effect.",
            keywords="từ điển tâm lý hành vi, hiệu ứng tâm lý, quán tính giấc ngủ, dư chấn chú ý, chiết khấu quá mức, zeigarnik",
            canonical=f"{DOMAIN}/tu-dien-tam-ly/",
            prefix=p,
            og_image=f"{DOMAIN}/og-guide.png",
            extra_ld=[
                breadcrumb_ld([("Trang chủ", f"{DOMAIN}/"), ("Từ điển tâm lý", f"{DOMAIN}/tu-dien-tam-ly/")]),
            ],
            faq=[
                ("Từ điển tâm lý hành vi Mindset OS có bao nhiêu thuật ngữ?", "Gồm 12 thuật ngữ tâm lý hành vi ứng dụng thực chiến, mỗi thuật ngữ có giải thích dễ hiểu, cách nhận diện và quy trình xử lý 3 bước."),
                ("Làm sao áp dụng thuật ngữ tâm lý vào luyện tập hằng ngày?", "Mỗi thuật ngữ liên kết trực tiếp với Thẻ Tư Duy tương ứng và 18 Flashcards 2 mặt để bạn chuyển từ tên gọi cơ chế sang câu chuyển mạch ngay lập tức."),
            ],
        )
        + render_nav(p, "")
        + '<main class="page-wrap">'
        + render_breadcrumb([("Trang chủ", p + "index.html"), ("Từ điển tâm lý", "#")])
        + '<section class="hero-card"><span class="eyebrow">Từ điển tâm lý hành vi</span>'
        + '<h1>12 Thuật Ngữ Tâm Lý Hành Vi Ứng Dụng Mỗi Ngày</h1>'
        + '<p class="lead">Nắm tên gọi của cơ chế tâm lý giúp bạn tách mình khỏi thói quen cũ: không còn tự trách vô ích mà tập trung thiết kế môi trường và câu chuyển mạch.</p>'
        + '<div class="cta-row"><a class="ios-btn primary" href="' + p + 'hub.html">Mở Hub tra cứu tổng hợp</a></div></section>'
        + '<div class="grid-3">'
        + "".join(
            f'<a class="link-card" href="{p}tam-ly/{g["slug"]}/"><span class="tag blue">{esc(g["category"])}</span><h3>{esc(g["title"])}</h3><p>{esc(g["summary"])}</p></a>'
            for g in glossary
        )
        + '</div>'
        + render_faq_html([
            ("Từ điển tâm lý hành vi Mindset OS có bao nhiêu thuật ngữ?", "Gồm 12 thuật ngữ tâm lý hành vi ứng dụng thực chiến, mỗi thuật ngữ có giải thích dễ hiểu, cách nhận diện và quy trình xử lý 3 bước."),
            ("Làm sao áp dụng thuật ngữ tâm lý vào luyện tập hằng ngày?", "Mỗi thuật ngữ liên kết trực tiếp với Thẻ Tư Duy tương ứng và 18 Flashcards 2 mặt để bạn chuyển từ tên gọi cơ chế sang câu chuyển mạch ngay lập tức."),
        ])
        + '</main>'
        + render_footer(p)
        + '</body></html>',
    )

    # ------------------------------------------------------------------
    # 6) Interactive Knowledge Hub: hub.html
    # ------------------------------------------------------------------
    urls.append((f"{DOMAIN}/hub.html", "0.9", "weekly"))
    all_fc_cards = "".join(
        f'<a class="link-card hub-item" data-cat="flashcard" data-group="{esc(fc["category"])}" data-q="{esc((fc["trigger"] + " " + (fc.get("psychTerm") or "") + " " + CATEGORY_LABEL.get(fc["category"], "")).lower())}" href="tu-duy/{tp["slug"]}/">'
        f'<span class="tag {("green" if fc["category"]=="gym" else "blue" if fc["category"]=="message" else "amber")}">{esc(CATEGORY_LABEL.get(fc["category"], ""))}</span>'
        f'<h3>{esc(fc["trigger"][:76])}{"..." if len(fc["trigger"])>76 else ""}</h3>'
        f'<p><strong>{esc(fc.get("psychTerm", ""))}</strong> — {esc(fc.get("mentalSwitch", "")[:110])}...</p></a>'
        for tp, fc in ((tp, fc_map.get(tp["fc_id"], {})) for tp in TOPIC_PROFILES)
    )
    all_term_cards = "".join(
        f'<a class="link-card hub-item" data-cat="term" data-group="all" data-q="{esc((g["title"] + " " + g["category"] + " " + g["summary"]).lower())}" href="tam-ly/{g["slug"]}/">'
        f'<span class="tag">{esc(g["category"])}</span><h3>{esc(g["title"])}</h3><p>{esc(g["summary"])}</p></a>'
        for g in glossary
    )
    all_bp_cards = "".join(
        f'<a class="link-card hub-item" data-cat="blueprint" data-group="all" data-q="{esc((bp_map[bid]["title"] + " " + bp_map[bid]["identity"]).lower())}" href="he-dieu-hanh/{slug}/">'
        f'<span class="tag blue">Mindset OS 5 lớp</span><h3>{esc(bp_map[bid]["title"])}</h3><p>{esc(bp_map[bid]["identity"])}</p></a>'
        for bid, slug, _, _ in bp_slugs
    )
    write_page(
        "hub.html",
        base_head(
            title="Cẩm Nang & Tra Cứu Mindset OS — 18 Flashcards &amp; 12 Thuật Ngữ",
            description="Tra cứu nhanh toàn bộ tri thức Mindset OS Suite: 18 thẻ flashcards, 12 thuật ngữ tâm lý hành vi và 3 bản đồ hệ điều hành tư duy 5 lớp, hỗ trợ tìm kiếm tức thì.",
            keywords="tra cứu mindset os, hub tri thức, thẻ tư duy, flashcards kích hoạt hành động, thuật ngữ tâm lý, hệ điều hành tư duy",
            canonical=f"{DOMAIN}/hub.html",
            prefix="",
            og_image=f"{DOMAIN}/og-guide.png",
            extra_ld=[
                breadcrumb_ld([
                    ("Trang chủ", f"{DOMAIN}/"),
                    ("Cẩm nang & Tra cứu", f"{DOMAIN}/hub.html"),
                ]),
            ],
            faq=[
                ("Hub tra cứu Mindset OS tìm kiếm được những gì?", "Tìm kiếm tức thì toàn bộ 3 bản đồ Mindset OS 5 lớp, 18 chủ đề tương ứng 18 thẻ flashcards và 12 thuật ngữ tâm lý hành vi theo tiếng Việt có dấu hoặc không dấu."),
                ("Bộ lọc tra cứu có cần kết nối mạng không?", "Không. Toàn bộ dữ liệu tra cứu và bộ lọc chạy hoàn toàn offline trên trình duyệt nhờ PWA service worker."),
            ],
        )
        + render_nav("", "hub.html")
        + '<main class="page-wrap">'
        + '<section class="hero-card"><span class="eyebrow">Tri thức &amp; Thẻ Tư Duy Mindset OS</span>'
        + '<h1>Tra Cứu Toàn Bộ Thẻ Tư Duy &amp; Hệ Điều Hành</h1>'
        + '<p class="lead">Tìm kiếm tức thì theo tình huống ma sát, tên hiệu ứng tâm lý hoặc mục tiêu (4h sáng, gym, tin nhắn, deep work...). Bộ lọc hoạt động hoàn toàn offline.</p>'
        + '<div style="margin-top:16px;max-width:560px;"><input id="hubSearch" class="search-input" type="search" placeholder="Tìm thẻ hoặc thuật ngữ: ví dụ Snooze, deep work, áy náy, 21h30..." aria-label="Tìm kiếm tri thức" /></div>'
        + '<div class="pill-bar" role="group" aria-label="Lọc danh mục">'
        + '<button type="button" class="ios-btn small primary hub-filter" data-filter="all">Tất cả</button>'
        + '<button type="button" class="ios-btn small hub-filter" data-filter="flashcard">18 Thẻ Flashcards</button>'
        + '<button type="button" class="ios-btn small hub-filter" data-filter="term">12 Thuật ngữ tâm lý</button>'
        + '<button type="button" class="ios-btn small hub-filter" data-filter="blueprint">3 Bản đồ 5 lớp</button>'
        + '</div>'
        + '<p id="hubCount" class="small muted" style="margin:12px 0 0;">Đang hiển thị tất cả tri thức.</p>'
        + '</section>'
        + '<section><div class="grid-2" id="hubGrid">' + all_bp_cards + all_fc_cards + all_term_cards + '</div></section>'
        + render_faq_html([
            ("Hub tra cứu Mindset OS tìm kiếm được những gì?", "Tìm kiếm tức thì toàn bộ 3 bản đồ Mindset OS 5 lớp, 18 chủ đề tương ứng 18 thẻ flashcards và 12 thuật ngữ tâm lý hành vi theo tiếng Việt có dấu hoặc không dấu."),
            ("Bộ lọc tra cứu có cần kết nối mạng không?", "Không. Toàn bộ dữ liệu tra cứu và bộ lọc chạy hoàn toàn offline trên trình duyệt nhờ PWA service worker."),
        ])
        + '</main>'
        + render_footer("")
        + '<script>'
        + '''(function(){
  var input = document.getElementById("hubSearch");
  var items = Array.prototype.slice.call(document.querySelectorAll(".hub-item"));
  var btns = Array.prototype.slice.call(document.querySelectorAll(".hub-filter"));
  var countEl = document.getElementById("hubCount");
  var activeFilter = "all";
  function apply(){
    var q = (input.value || "").trim().toLowerCase();
    var shown = 0;
    items.forEach(function(el){
      var okCat = activeFilter === "all" || el.getAttribute("data-cat") === activeFilter;
      var okQ = !q || (el.getAttribute("data-q") || "").indexOf(q) !== -1;
      var vis = okCat && okQ;
      el.style.display = vis ? "" : "none";
      if (vis) shown++;
    });
    countEl.textContent = "Hiển thị " + shown + " / " + items.length + " mục phù hợp.";
  }
  btns.forEach(function(b){
    b.addEventListener("click", function(){
      activeFilter = b.getAttribute("data-filter");
      btns.forEach(function(x){ x.classList.remove("primary"); });
      b.classList.add("primary");
      apply();
    });
  });
  input.addEventListener("input", apply);
  var params = new URLSearchParams(location.search);
  if (params.get("cat")) {
    input.value = params.get("cat");
    apply();
  }
})();'''
        + '</script>'
        + '</body></html>',
    )

    # ------------------------------------------------------------------
    # 7) sitemap.xml and robots.txt
    # ------------------------------------------------------------------
    sm_lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    seen_locs = set()
    for loc, prio, freq in urls:
        if loc in seen_locs:
            continue
        seen_locs.add(loc)
        sm_lines.append("  <url>")
        sm_lines.append(f"    <loc>{esc(loc)}</loc>")
        sm_lines.append(f"    <lastmod>{LASTMOD}</lastmod>")
        sm_lines.append(f"    <changefreq>{freq}</changefreq>")
        sm_lines.append(f"    <priority>{prio}</priority>")
        sm_lines.append("  </url>")
    sm_lines.append("</urlset>\n")
    (PUBLIC / "sitemap.xml").write_text("\n".join(sm_lines), encoding="utf-8")

    robots = (
        "User-agent: *\n"
        "Allow: /\n\n"
        f"Sitemap: {DOMAIN}/sitemap.xml\n"
    )
    (PUBLIC / "robots.txt").write_text(robots, encoding="utf-8")

    print(f"SEO pages generated successfully! Total clean URLs in sitemap: {len(seen_locs)}")


if __name__ == "__main__":
    generate()
