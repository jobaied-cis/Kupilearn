"""AI extraction: LLM parsing of unstructured text (OCR output, web pages,
teacher notes) into a validated CurriculumResource-like structure.

Uses any OpenAI-compatible endpoint (OpenAI, DeepSeek, Qwen, local Ollama/vLLM)
with JSON mode; the result is validated with Pydantic before it is stored."""
from __future__ import annotations

import json
import os
import urllib.request

from pydantic import BaseModel, Field


class ExtractedLesson(BaseModel):
    title: str
    subject: str
    class_level: int = Field(ge=6, le=10)
    key_terms: list[str]
    objectives: list[str]
    summary: str


PROMPT = ("Extract the lesson structure from this school material. Return JSON with keys: "
          "title, subject, class_level (6-10), key_terms, objectives, summary. Material:\n\n{text}")


def extract(text: str, base_url: str | None = None, model: str | None = None, api_key: str | None = None) -> ExtractedLesson:
    base = (base_url or os.environ.get("KUPI_EXTRACT_BASE_URL", "http://localhost:11434/v1")).rstrip("/")
    body = {"model": model or os.environ.get("KUPI_EXTRACT_MODEL", "qwen2.5:7b"), "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": PROMPT.format(text=text[:12000])}]}
    headers = {"content-type": "application/json"}
    if api_key or os.environ.get("KUPI_EXTRACT_API_KEY"):
        headers["authorization"] = f"Bearer {api_key or os.environ['KUPI_EXTRACT_API_KEY']}"
    req = urllib.request.Request(f"{base}/chat/completions", data=json.dumps(body).encode(), headers=headers)
    with urllib.request.urlopen(req, timeout=120) as res:  # noqa: S310 - configured endpoint
        content = json.loads(res.read())["choices"][0]["message"]["content"]
    return ExtractedLesson.model_validate_json(content)
