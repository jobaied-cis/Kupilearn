"""Web scraping (Playwright) for publicly accessible educational pages.

Respects robots.txt, identifies itself, rate-limits requests, and keeps only
the main text (via parsing.parsers.parse_html). Output: CurriculumResource dicts.

    pip install playwright && playwright install chromium
"""
from __future__ import annotations

import hashlib
import time
import urllib.robotparser
from urllib.parse import urlparse

from kupi_data.parsing.parsers import parse_html

USER_AGENT = "KupiEducationBot/1.0 (+educational research; respects robots.txt)"


def allowed_by_robots(url: str) -> bool:
    parts = urlparse(url)
    rp = urllib.robotparser.RobotFileParser(f"{parts.scheme}://{parts.netloc}/robots.txt")
    try:
        rp.read()
    except OSError:
        return False
    return rp.can_fetch(USER_AGENT, url)


def scrape(urls: list[str], class_level: int, subject: str, delay_s: float = 2.0) -> list[dict]:
    from playwright.sync_api import sync_playwright

    resources = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(user_agent=USER_AGENT)
        for url in urls:
            if not allowed_by_robots(url):
                continue
            page.goto(url, wait_until="domcontentloaded", timeout=30_000)
            parsed = parse_html(page.content())
            if len(parsed["text"]) >= 200:
                resources.append({"id": hashlib.sha256(url.encode()).hexdigest()[:12], "class_level": class_level, "subject": subject,
                                  "title": (parsed["headings"] or [page.title()])[0], "text": parsed["text"], "source": url, "source_type": "web"})
            time.sleep(delay_s)
        browser.close()
    return resources
