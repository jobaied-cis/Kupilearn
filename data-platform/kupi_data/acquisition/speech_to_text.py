"""Speech-to-text (Whisper) for recorded lessons and students' spoken answers.
Runs locally with faster-whisper (preferred) or openai-whisper - audio never
leaves the machine."""
from __future__ import annotations

import os


def transcribe(path: str, language: str | None = None) -> dict:
    model_name = os.environ.get("KUPI_WHISPER_MODEL", "small")
    try:
        from faster_whisper import WhisperModel

        segments, info = WhisperModel(model_name, compute_type="int8").transcribe(path, language=language)
        segs = [{"start": s.start, "end": s.end, "text": s.text.strip()} for s in segments]
        return {"engine": "faster-whisper", "language": info.language, "text": " ".join(s["text"] for s in segs), "segments": segs}
    except ImportError:
        import whisper

        result = whisper.load_model(model_name).transcribe(path, language=language)
        return {"engine": "openai-whisper", "language": result.get("language"), "text": result["text"].strip(), "segments": result.get("segments", [])}
