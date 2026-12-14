"""Formatters / converters: normalised records → CSV, JSONL, Markdown, and
RAG-ready chunk documents (consistent representation across the stack)."""
from __future__ import annotations

import csv
import io
import json


def to_csv(rows: list[dict]) -> str:
    if not rows:
        return ""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue()


def to_jsonl(rows: list[dict]) -> str:
    return "\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + ("\n" if rows else "")


def to_markdown_table(rows: list[dict]) -> str:
    if not rows:
        return ""
    keys = list(rows[0].keys())
    lines = ["| " + " | ".join(keys) + " |", "|" + "---|" * len(keys)]
    lines += ["| " + " | ".join(str(r.get(k, "")) for k in keys) + " |" for r in rows]
    return "\n".join(lines)


def to_rag_chunks(resource: dict, max_chars: int = 1200) -> list[dict]:
    """Split a validated CurriculumResource into chunks with hierarchy metadata (for scripts/rag/ingest.py)."""
    paras = [p.strip() for p in resource["text"].split("\n\n") if p.strip()]
    chunks, buf = [], ""
    for p in paras:
        if buf and len(buf) + len(p) > max_chars:
            chunks.append(buf)
            buf = ""
        buf = f"{buf}\n\n{p}".strip()
    if buf:
        chunks.append(buf)
    return [{"id": f"{resource['id']}-{i + 1}", "classLevel": resource["class_level"], "subject": resource["subject"],
             "chapterTitle": resource["title"], "kind": "passage", "text": c, "source": resource["source"]} for i, c in enumerate(chunks)]
