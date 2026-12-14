"""Data cleaning & enrichment: key normalisation, Bengali digits, % scores,
dd/mm/yyyy dates, whitespace, Unicode NFC, language tagging and dedup."""
from __future__ import annotations

import hashlib
import re
import unicodedata

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def snake(key: str) -> str:
    key = re.sub(r"(?<=[a-z0-9])([A-Z])", r"_\1", key.strip())
    return re.sub(r"[\s\-]+", "_", key).lower()


def detect_language(text: str) -> str:
    bn = len(re.findall(r"[\u0980-\u09FF]", text))
    en = len(re.findall(r"[A-Za-z]", text))
    if bn + en == 0:
        return "en"
    share = bn / (bn + en)
    return "bn" if share > 0.7 else "en" if share < 0.15 else "mixed"


def clean_text(text: str) -> str:
    text = unicodedata.normalize("NFC", text).translate(BN_DIGITS)
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def clean_record(row: dict) -> dict:
    out = {snake(k): (clean_text(v) if isinstance(v, str) else v) for k, v in row.items()}
    score = out.get("score")
    if isinstance(score, str) and score.endswith("%"):
        out["score"] = float(score[:-1]) / 100
    elif score not in (None, "") and float(score) > 1:
        out["score"] = float(score) / 100
    date = out.get("date")
    if isinstance(date, str) and re.fullmatch(r"\d{2}/\d{2}/\d{4}", date):
        d, m, y = date.split("/")
        out["date"] = f"{y}-{m}-{d}"
    if isinstance(out.get("activity"), str):
        out["activity"] = out["activity"].lower()
    return out


def dedupe(rows: list[dict], keys: tuple[str, ...]) -> list[dict]:
    seen, out = set(), []
    for r in rows:
        h = hashlib.sha256("|".join(str(r.get(k)) for k in keys).encode()).hexdigest()
        if h not in seen:
            seen.add(h)
            out.append(r)
    return out
