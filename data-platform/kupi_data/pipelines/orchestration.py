"""Pipeline orchestration: a small DAG runner with retries, per-step lineage
(kupi_data.lineage) and structured logs. Airflow (automation/airflow) and n8n
call the same steps; this runner is the local/CI executor."""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Callable

from kupi_data.lineage import RunLineage, StepRecord


@dataclass
class Step:
    name: str
    fn: Callable[[dict], dict]
    depends_on: list[str] = field(default_factory=list)
    retries: int = 1


class Pipeline:
    def __init__(self, name: str, steps: list[Step]):
        self.name, self.steps = name, {s.name: s for s in steps}

    def order(self) -> list[Step]:
        done, out = set(), []
        while len(out) < len(self.steps):
            ready = [s for s in self.steps.values() if s.name not in done and set(s.depends_on) <= done]
            if not ready:
                raise ValueError("Pipeline has a cycle or a missing dependency")
            for s in ready:
                out.append(s)
                done.add(s.name)
        return out

    def run(self, context: dict | None = None) -> tuple[dict, RunLineage]:
        ctx, lineage = dict(context or {}), RunLineage(self.name)
        for step in self.order():
            started, error = time.perf_counter(), None
            rows_in = len(ctx.get("rows", []))
            for attempt in range(step.retries + 1):
                try:
                    ctx.update(step.fn(ctx))
                    error = None
                    break
                except Exception as exc:  # noqa: BLE001 - recorded in lineage, retried
                    error = f"{type(exc).__name__}: {exc}"
            lineage.steps.append(StepRecord(step.name, step.depends_on, [step.name], rows_in, len(ctx.get("rows", [])),
                                            round((time.perf_counter() - started) * 1000, 2), "failed" if error else "ok", error))
            if error:
                break
        return ctx, lineage
