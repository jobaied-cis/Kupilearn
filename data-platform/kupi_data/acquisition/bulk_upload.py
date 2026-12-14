"""Bulk upload intake (CSV / XLSX / JSON / PDF) → cleaned + validated records."""
from __future__ import annotations

from pathlib import Path

from kupi_data.parsing.cleaning import clean_record, dedupe
from kupi_data.parsing.parsers import parse_file
from kupi_data.parsing.schema import validate_records


def intake(path: str) -> dict:
    ext = Path(path).suffix.lower()
    parsed = parse_file(path)
    if ext == ".pdf":
        return {"kind": "document", "pages": len(parsed), "text_pages": sum(1 for p in parsed if p["text"].strip())}
    rows = parsed if isinstance(parsed, list) else parsed.get("rows", [])
    cleaned = dedupe([clean_record(r) for r in rows], ("student_id", "topic_id", "activity", "date", "score"))
    ok, errors = validate_records(cleaned)
    return {"kind": "records", "received": len(rows), "accepted": [r.model_dump() for r in ok], "rejected": errors, "duplicates": len(rows) - len(cleaned)}
