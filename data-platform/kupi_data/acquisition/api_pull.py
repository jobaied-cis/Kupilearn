"""API pull / SDK integration: fetch JSON from external APIs (e.g. the Kupi
API itself, school MIS exports) with retries and pagination."""
from __future__ import annotations

import json
import time
import urllib.request


def pull_json(url: str, headers: dict | None = None, retries: int = 3, backoff_s: float = 1.0) -> object:
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"accept": "application/json", **(headers or {})})
            with urllib.request.urlopen(req, timeout=30) as res:  # noqa: S310 - caller-provided trusted URL
                return json.loads(res.read())
        except OSError as exc:
            last = exc
            time.sleep(backoff_s * (2 ** attempt))
    raise RuntimeError(f"API pull failed after {retries} attempts: {last}")


def pull_paginated(url: str, page_param: str = "page", max_pages: int = 50, **kw) -> list:
    out = []
    for page in range(1, max_pages + 1):
        batch = pull_json(f"{url}{'&' if '?' in url else '?'}{page_param}={page}", **kw)
        items = batch.get("records", batch) if isinstance(batch, dict) else batch
        if not items:
            break
        out.extend(items)
    return out
