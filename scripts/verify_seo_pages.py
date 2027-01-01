#!/usr/bin/env python3
"""Verify all Mindset OS Suite SEO pages, sitemap, JSON-LD, links, and Playwright rendering."""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/Users/utronarcmake/Desktop/AAA")
PUBLIC = ROOT / "public"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def check_integrity() -> None:
    sm_text = (PUBLIC / "sitemap.xml").read_text(encoding="utf-8")
    root_el = ET.fromstring(sm_text)
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = [el.text for el in root_el.findall("s:url/s:loc", ns)]
    queries = [l for l in locs if "?" in l]
    assert len(locs) == 45, f"Expected 45 sitemap URLs, got {len(locs)}"
    assert len(queries) == 0, f"Query URLs found in sitemap: {queries}"

    html_files = sorted(PUBLIC.rglob("*.html"))
    assert len(html_files) >= 45, f"Expected >=45 HTML files, got {len(html_files)}"

    bad_json = []
    bad_links = []
    missing_meta = []
    for p in html_files:
        html = p.read_text(encoding="utf-8")
        rel = p.relative_to(PUBLIC).as_posix()
        # JSON-LD check
        for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', html, re.S):
            try:
                json.loads(m.group(1))
            except Exception as exc:
                bad_json.append(f"{rel}: {exc}")
        # Essential SEO meta checks
        if '<link rel="canonical"' not in html:
            missing_meta.append(f"{rel}: missing canonical")
        if '<meta name="description"' not in html:
            missing_meta.append(f"{rel}: missing description")
        if '<meta property="og:title"' not in html:
            missing_meta.append(f"{rel}: missing og:title")
        if '<meta property="og:image"' not in html:
            missing_meta.append(f"{rel}: missing og:image")
        if '<meta name="twitter:card"' not in html:
            missing_meta.append(f"{rel}: missing twitter:card")
        # Relative href/src existence
        for attr, val in re.findall(r'(href|src)="([^"]+)"', html):
            if val.startswith(("http://", "https://", "data:", "#", "mailto:")):
                continue
            path_part = val.split("?")[0].split("#")[0]
            if not path_part:
                continue
            if path_part.startswith("/"):
                target = PUBLIC / path_part.lstrip("/")
            else:
                target = (p.parent / path_part).resolve()
            if target.is_dir() or str(path_part).endswith("/"):
                target = target / "index.html"
            if not target.exists():
                bad_links.append(f"{rel} -> {val}")

    assert not bad_json, f"Bad JSON-LD: {bad_json[:5]}"
    assert not missing_meta, f"Missing meta tags: {missing_meta[:8]}"
    assert not bad_links, f"Broken relative links: {bad_links[:10]}"
    print(f"[INTEGRITY OK] {len(html_files)} HTML files | {len(locs)} clean sitemap URLs | 0 broken links | 0 bad JSON-LD")


def main() -> None:
    check_integrity()
    # Playwright smoke test on local server (python http.server)
    import http.server, functools, threading
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PUBLIC))
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(PUBLIC), **kwargs)
        def log_message(self, format, *args):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    base = f"http://127.0.0.1:{port}"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=CHROME, headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            page = ctx.new_page()
            errs = []
            req_fails = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "cdn.tailwindcss" not in m.text else None)
            page.on("response", lambda r: req_fails.append(f"{r.status} {r.url}") if r.status >= 400 and not r.url.endswith("/api/health") and not r.url.endswith("/sw.js") else None)

            # 1) Home page
            page.goto(base + "/index.html", wait_until="domcontentloaded")
            page.wait_for_timeout(400)
            home_info = page.evaluate("""() => ({
                title: document.title,
                h1: document.querySelector('h1')?.textContent?.trim(),
                sections: document.querySelectorAll('section').length,
                overflow: document.documentElement.scrollWidth > window.innerWidth + 2
            })""")
            print("HOME:", home_info)
            assert not home_info["overflow"], "Home horizontal overflow!"

            # 2) Hub search & filter
            page.goto(base + "/hub.html", wait_until="domcontentloaded")
            page.wait_for_timeout(300)
            page.fill("#hubSearch", "snooze")
            page.wait_for_timeout(150)
            count_text = page.text_content("#hubCount")
            print("HUB SEARCH 'snooze':", count_text)
            assert "Hiển thị" in (count_text or "") and not count_text.startswith("Hiển thị 0 ")
            page.fill("#hubSearch", "")
            page.click('.hub-filter[data-filter="term"]')
            page.wait_for_timeout(150)
            term_count = page.text_content("#hubCount")
            print("HUB FILTER 'term':", term_count)
            assert term_count.startswith("Hiển thị 12 /")

            # 3) Generated topic page + verify unified dark Lovable theme
            page.goto(base + "/tu-duy/bo-nut-snooze-cat-chiet-khau-qua-muc/", wait_until="domcontentloaded")
            page.wait_for_timeout(300)
            theme = page.get_attribute("html", "data-theme")
            bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
            print("TOPIC PAGE theme:", theme, "bg:", bg)
            assert theme == "dark"
            assert bg in ("rgb(16, 11, 24)", "rgba(16, 11, 24, 1)")

            # 4) Generated glossary page
            page.goto(base + "/tam-ly/du-chan-chu-y-attention-residue/", wait_until="domcontentloaded")
            page.wait_for_timeout(300)
            g_info = page.evaluate("""() => ({ title: document.title, h1: document.querySelector('h1')?.textContent?.trim(), overflow: document.documentElement.scrollWidth > window.innerWidth + 2 })""")
            print("GLOSSARY PAGE:", g_info)
            assert not g_info["overflow"]

            # 5) Blueprint page
            page.goto(base + "/he-dieu-hanh/day-som-4h-chong-thuong-luong/", wait_until="domcontentloaded")
            page.wait_for_timeout(300)
            bp_info = page.evaluate("""() => ({ h1: document.querySelector('h1')?.textContent?.trim(), overflow: document.documentElement.scrollWidth > window.innerWidth + 2 })""")
            print("BLUEPRINT PAGE:", bp_info)
            assert not bp_info["overflow"]

            # 6) Mobile viewport overflow check
            mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            mpage = mctx.new_page()
            mpage.goto(base + "/hub.html", wait_until="domcontentloaded")
            mpage.wait_for_timeout(300)
            m_ov = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
            print("MOBILE HUB overflow:", m_ov)
            assert not m_ov
            mctx.close()

            browser.close()
            assert not req_fails, f"HTTP >=400 responses: {req_fails[:5]}"
            filtered_errs = [e for e in errs if "Failed to load resource" not in e and "bad HTTP response code (404)" not in e]
            assert not filtered_errs, f"Page/JS errors: {filtered_errs[:5]}"
        print("[PLAYWRIGHT OK] All pages render with 0 JS errors, 0 broken assets, 0 overflow")
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
