"""Data lineage + observability for pipeline runs: every step records its inputs,
outputs, row counts, duration and status so any dataset can be traced to its source."""
from __future__ import annotations

import json
import time
import uuid
from dataclasses import asdict, dataclass, field


@dataclass
class StepRecord:
    step: str
    inputs: list[str]
    outputs: list[str]
    rows_in: int
    rows_out: int
    duration_ms: float
    status: str
    error: str | None = None


@dataclass
class RunLineage:
    pipeline: str
    run_id: str = field(default_factory=lambda: uuid.uuid4().hex[:12])
    started_at: float = field(default_factory=time.time)
    steps: list[StepRecord] = field(default_factory=list)

    def to_json(self) -> str:
        return json.dumps(asdict(self), ensure_ascii=False, indent=2)
