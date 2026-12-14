"""Schema validation (Pydantic) - the same contract as LearningRecordSchema in
src/lib/data/ingestion.ts and the learning_records table in Supabase."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, ValidationError


class LearningRecord(BaseModel):
    student_id: str = Field(pattern=r"^[A-Za-z0-9_-]{3,64}$")
    class_level: int = Field(ge=6, le=10)
    topic_id: str = Field(min_length=1, max_length=64)
    activity: Literal["lesson", "practice", "quiz", "game", "interactive", "homework"]
    score: float = Field(ge=0, le=1)
    duration_sec: int = Field(ge=0, le=36_000)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


class CurriculumResource(BaseModel):
    """A learning resource acquired from PDFs, web pages, OCR or speech."""
    id: str
    class_level: int = Field(ge=6, le=10)
    subject: str
    title: str
    text: str = Field(min_length=20)
    source: str
    source_type: Literal["pdf", "web", "ocr", "speech", "upload", "api", "email", "dataset", "synthetic"]
    language: Literal["bn", "en", "mixed"] = "en"


def validate_records(rows: list[dict]) -> tuple[list[LearningRecord], list[dict]]:
    ok, errors = [], []
    for i, row in enumerate(rows, start=1):
        try:
            ok.append(LearningRecord.model_validate(row))
        except ValidationError as exc:
            errors.append({"row": i, "errors": [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()]})
    return ok, errors
