#!/usr/bin/env python3
"""Verify live production SEO, Worker AI API, and UI on https://mindset.brand.io.vn."""
from __future__ import annotations

import json
import urllib.request
import xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
URLS = [
    "https://mindset.brand.io.vn/",
    "https://mindset.brand.io.vn/mindset-os.html",
    "https://mindset.brand.io.vn/mindset-flashcards.html",
    "https://mindset.brand.io.vn/studio.html",
    "https://mindset.brand.io.vn/hub.html",
    "https://mindset.brand.io.vn/robots.txt",
    "https://mindset.brand.io.vn/sitemap.xml",
    "https://mindset.brand.io.vn/manifest.json",
    "https://mindset.brand.io.vn/og-cover.png",
    "https://mindset.brand.io.vn/icon-512.png",
    "https://mindset.brand.io.vn/seo-pages.css",
    "https://mindset.brand.io.vn/gioi-thieu/",
    "https://mindset.brand.io.vn/mindset-os-5-lop/",
    "https://mindset.brand.io.vn/flashcards-kich-hoat-hanh-dong/",
    "https://mindset.brand.io.vn/ai-studio/",
    "https://mindset.brand.io.vn/cam-nang/",
    "https://mindset.brand.io.vn/tu-dien-tam-ly/",
    "https://mindset.brand.io.vn/he-dieu-hanh/day-som-4h-chong-thuong-luong/",
    "https://mindset.brand.io.vn/he-dieu-hanh/day-som-5h-khong-met/",
    "https://mindset.brand.io.vn/he-dieu-hanh/tap-gym-ben-bi/",
    "https://mindset.brand.io.vn/tu-duy/bo-nut-snooze-cat-chiet-khau-qua-muc/",
    "https://mindset.brand.io.vn/tam-ly/du-chan-chu-y-attention-residue/",
]


def fetch(url: str, headers: dict | None = None) -> tuple[int, bytes, dict]:
    req = urllib.request.Request(url, headers={
        "User-Agent": "MindsetOS-Verifier/1.0",
        "Cache-Control": "no-cache",
        **(headers or {}),
    })
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.status, r.read(), dict(r.headers)


def main() -> None:
    for u in URLS:
        st, data, hdrs = fetch(u)
        print(f"{st} {len(data):>8,d} bytes  {u}")
        assert st == 200, f"Expected 200 on {u}, got {st}"
        if u.endswith("sitemap.xml"):
            root = ET.fromstring(data.decode("utf-8"))
            ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
            locs = [el.text for el in root.findall("s:url/s:loc", ns)]
            assert len(locs) == 44 and not any("?" in l for l in locs), f"Bad sitemap: {len(locs)}"
            print(f"  LIVE sitemap: {len(locs)} clean URLs, 0 query URLs")
        if u.endswith("manifest.json"):
            mf = json.loads(data.decode("utf-8"))
            assert len(mf.get("icons", [])) == 3
        if u.endswith("/"):
            text = data.decode("utf-8", errors="ignore")
            assert '<link rel="canonical"' in text
            assert '<meta property="og:image"' in text
            assert "application/ld+json" in text

    # Worker live checks
    st, data, _ = fetch("https://brand-ai-gateway.brand-io-vn.workers.dev/api/health", {"Origin": "https://mindset.brand.io.vn"})
    health = json.loads(data.decode("utf-8"))
    print("WORKER HEALTH:", health)
    assert health.get("ok") is True and health.get("hasApiKey") is True

    # Playwright live test: AI Mini + hub search
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.goto("https://mindset.brand.io.vn/?v=2", wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(1200)
        info = page.evaluate("""() => ({
            title: document.title,
            canonical: document.querySelector('link[rel="canonical"]')?.href,
            hasHubLink: !!document.querySelector('a[href="./hub.html"]'),
            aiFabText: document.querySelector('#aimStatusLabel')?.textContent?.trim() || ''
        })""")
        print("LIVE PLAYWRIGHT HOME:", info)
        # Open AI Mini panel and verify status says ready
        page.click("#aimFab")
        page.wait_for_timeout(900)
        sub = page.text_content("#aimStatusLabel")
        print("LIVE AI MINI STATUS:", sub)
        assert "Cloudflare Worker" in (sub or "") and "deepseek-v4.1-flash" in (sub or "")
        browser.close()
    print("[LIVE VERIFICATION OK]")


if __name__ == "__main__":
    main()
