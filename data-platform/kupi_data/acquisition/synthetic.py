"""Synthetic data: seeded learning records for demos/tests (stdlib, deterministic),
always tagged source="synthetic" so it is never confused with real learners."""
from __future__ import annotations

import random
from datetime import date, timedelta

TOPICS = ["c6-math-factors", "c6-math-fractions", "c6-math-equations", "c6-math-area", "c6-sci-plants"]


def learning_records(students: int = 24, days: int = 21, seed: int = 42) -> list[dict]:
    rng = random.Random(seed)
    start = date(2026, 11, 16)
    rows = []
    for s in range(students):
        ability, engagement = 0.35 + rng.random() * 0.6, 0.3 + rng.random() * 0.7
        for d in range(days):
            if rng.random() > engagement:
                continue
            rows.append({"student_id": f"demo_{s + 1:03d}", "class_level": 6, "topic_id": rng.choice(TOPICS),
                         "activity": rng.choice(["practice", "quiz", "game", "lesson"]),
                         "score": round(min(1, max(0, ability + d * 0.008 + (rng.random() - 0.5) * 0.3)), 2),
                         "duration_sec": 120 + rng.randrange(900), "date": (start + timedelta(days=d)).isoformat(), "source": "synthetic"})
    return rows
