"""Parsers for every raw format Kupi handles.

stdlib: JSON, JSONL, CSV, Markdown (tables + headings), HTML (text + headings).
Optional: XLSX (openpyxl), PDF (PyMuPDF), images (Pillow + Tesseract via
acquisition/ocr.py), audio (Whisper via acquisition/speech_to_text.py),
video (ffprobe metadata + audio track transcription)."""
from __future__ import annotations

import csv
import io
import json
import re
import shutil
import subprocess
from html.parser import HTMLParser
from pathlib import Path


def parse_json(text: str) -> list[dict]:
    data = json.loads(text)
    return data if isinstance(data, list) else [data]


def parse_jsonl(text: str) -> list[dict]:
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def parse_csv(text: str) -> list[dict]:
    return list(csv.DictReader(io.StringIO(text)))


def parse_markdown(text: str) -> dict:
    """Headings (for hierarchical chunking) and pipe tables (as rows)."""
    headings = [{"level": len(m.group(1)), "title": m.group(2).strip()} for m in re.finditer(r"^(#{1,6})\s+(.+)$", text, re.M)]
    rows, header = [], None
    for line in text.splitlines():
        if not line.strip().startswith("|"):
            header = None
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if header is None:
            header = cells
        elif not all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
            rows.append(dict(zip(header, cells)))
    return {"headings": headings, "rows": rows}


class _HtmlText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts: list[str] = []
        self.headings: list[str] = []
        self._skip = 0
        self._in_heading = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "nav", "footer"):
            self._skip += 1
        self._in_heading = tag in ("h1", "h2", "h3")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "nav", "footer"):
            self._skip -= 1
        if tag in ("h1", "h2", "h3"):
            self._in_heading = False
        if tag in ("p", "li", "h1", "h2", "h3", "br", "div"):
            self.parts.append("\n")

    def handle_data(self, data):
        if self._skip:
            return
        self.parts.append(data)
        if self._in_heading and data.strip():
            self.headings.append(data.strip())


def parse_html(html: str) -> dict:
    p = _HtmlText()
    p.feed(html)
    text = re.sub(r"\n\s*\n+", "\n\n", "".join(p.parts)).strip()
    return {"text": text, "headings": p.headings}


def parse_xlsx(path: str) -> list[dict]:
    from openpyxl import load_workbook

    ws = load_workbook(path, read_only=True, data_only=True).active
    rows = list(ws.iter_rows(values_only=True))
    header = [str(h) for h in rows[0]]
    return [dict(zip(header, r)) for r in rows[1:]]


def parse_pdf(path: str) -> list[dict]:
    import pymupdf

    doc = pymupdf.open(path)
    return [{"page": i + 1, "text": doc[i].get_text()} for i in range(doc.page_count)]


def video_metadata(path: str) -> dict:
    if not shutil.which("ffprobe"):
        raise RuntimeError("ffprobe (FFmpeg) is required for video metadata")
    out = subprocess.run(["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", path], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def parse_file(path: str) -> object:
    """Dispatch by extension: json, jsonl, csv, md, html, xlsx, pdf, png/jpg (OCR), mp3/wav (speech), mp4 (video)."""
    ext = Path(path).suffix.lower()
    if ext in (".png", ".jpg", ".jpeg"):
        from kupi_data.acquisition.ocr import ocr_image
        return ocr_image(path)
    if ext in (".mp3", ".wav", ".m4a"):
        from kupi_data.acquisition.speech_to_text import transcribe
        return transcribe(path)
    if ext == ".mp4":
        return video_metadata(path)
    if ext == ".xlsx":
        return parse_xlsx(path)
    if ext == ".pdf":
        return parse_pdf(path)
    text = Path(path).read_text(encoding="utf-8")
    return {".json": parse_json, ".jsonl": parse_jsonl, ".csv": parse_csv, ".md": parse_markdown, ".html": parse_html, ".htm": parse_html}[ext](text)
