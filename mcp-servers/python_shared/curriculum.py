"""Curriculum lookups for the Python MCP servers.

Reads data/curriculum/nctb-catalog.json, exported from the TypeScript source
of truth (src/lib/nctb/catalog.ts) by `npm run export:curriculum`.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

CATALOG_PATH = Path(__file__).resolve().parents[2] / "data" / "curriculum" / "nctb-catalog.json"


@lru_cache(maxsize=1)
def load_catalog() -> dict:
    return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))


def find_topic(class_level: int, topic_id: str) -> dict | None:
    for cls in load_catalog()["classes"]:
        if cls["classLevel"] != class_level:
            continue
        for subject in cls["subjects"]:
            for chapter in subject["chapters"]:
                for topic in chapter["topics"]:
                    if topic["id"] == topic_id:
                        return {"subject": subject["title"], "chapter": chapter["title"], **topic}
    return None
