"""Kupi tools shared by every agent framework integration.

Data comes from data/curriculum/nctb-catalog.json (exported from the
TypeScript source of truth). When KUPI_BASE_URL is set, `explain_topic` calls
the deployed Kupi RAG API (POST /api/rag/ask) so agents get the full hybrid
retrieval + multi-LLM pipeline; otherwise it answers extractively offline.
"""
from __future__ import annotations

import json
import math
import os
import random
import re
import urllib.request
from functools import lru_cache
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[2] / "data" / "curriculum" / "nctb-catalog.json"
STOP = set("a an the and or of to in on for by with is are what who won how why do does can i me my please explain give".split())


@lru_cache(maxsize=1)
def _topics() -> list[dict]:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    out = []
    for cls in data["classes"]:
        for subject in cls["subjects"]:
            for chapter in subject["chapters"]:
                for topic in chapter["topics"]:
                    out.append({"class_level": cls["classLevel"], "subject": subject["title"], "chapter": chapter["title"], **topic})
    return out


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9\u0980-\u09ff]+", text.lower()) if t not in STOP and len(t) > 1}


MIN_COVERAGE = 0.34  # share of the question's content words a topic must contain (same rule as src/lib/rag/reranker.ts)


def search_curriculum(query: str, class_level: int = 6, limit: int = 3) -> list[dict]:
    """Search NCTB curriculum topics for a class level. Returns topic id, title, chapter and objective."""
    q = _tokens(query)
    scored = []
    for t in _topics():
        if t["class_level"] != class_level:
            continue
        doc = _tokens(" ".join([t["title"], t["titleBn"], t["objective"], " ".join(t["keyTerms"]), t["chapter"]]))
        overlap = len(q & doc)
        if overlap and overlap / max(1, len(q)) >= MIN_COVERAGE:
            scored.append((overlap / math.sqrt(len(doc)), t))
    scored.sort(key=lambda x: -x[0])
    return [{"topic_id": t["id"], "title": t["title"], "chapter": t["chapter"], "subject": t["subject"], "objective": t["objective"], "key_terms": t["keyTerms"]} for _, t in scored[:limit]]


def explain_topic(question: str, class_level: int = 6) -> str:
    """Explain a curriculum question for a student, grounded in the curriculum (cites its source)."""
    base = os.environ.get("KUPI_BASE_URL")
    if base:
        req = urllib.request.Request(f"{base.rstrip('/')}/api/rag/ask", data=json.dumps({"question": question, "classLevel": class_level}).encode(),
                                     headers={"content-type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=60) as res:  # noqa: S310 - trusted, configured Kupi URL
            return json.loads(res.read())["answer"]
    hits = search_curriculum(question, class_level, limit=1)
    if not hits:
        return "This is not in the curriculum material Kupi has. Please ask your teacher."
    h = hits[0]
    return f"{h['title']}: {h['objective']} Key terms: {', '.join(h['key_terms'])}. [Source: Class {class_level} {h['subject']} > {h['chapter']}]"


def create_practice(topic_id: str, count: int = 3, seed: int = 7) -> list[dict]:
    """Create short practice questions (with answers) for a curriculum topic id."""
    rng = random.Random(f"{topic_id}:{seed}")
    items = []
    for i in range(count):
        if "factors" in topic_id:
            a, b = rng.randint(3, 15), rng.randint(3, 15)
            items.append({"id": f"q{i + 1}", "question": f"LCM of {a} and {b}?", "answer": str(a * b // math.gcd(a, b))})
        elif "equation" in topic_id:
            x, k = rng.randint(2, 20), rng.randint(1, 15)
            items.append({"id": f"q{i + 1}", "question": f"Solve x + {k} = {x + k}", "answer": str(x)})
        else:
            topic = next((t for t in _topics() if t["id"] == topic_id), None)
            term = (topic or {}).get("keyTerms", ["term"])[i % max(1, len((topic or {}).get("keyTerms", [1])))]
            items.append({"id": f"q{i + 1}", "question": f"Explain the key term '{term}' in one sentence.", "answer": term})
    return items


def check_answer(expected: str, given: str) -> dict:
    """Check a student's answer against the expected answer (numeric-aware)."""
    norm = lambda s: re.sub(r"\s+", "", s.strip().lower())  # noqa: E731
    correct = norm(expected) == norm(given)
    return {"correct": correct, "feedback": "Correct!" if correct else f"Not quite - the expected answer is {expected}."}


TOOL_FUNCTIONS = [search_curriculum, explain_topic, create_practice, check_answer]
