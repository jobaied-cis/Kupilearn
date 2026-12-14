"""Rule engine / heuristics (non-AI): transparent alerts for teachers and guardians."""
from __future__ import annotations

from collections import defaultdict

RULES = [
    ("learner_struggling", lambda s: s["accuracy"] < 0.4, "warning", "Accuracy below 40% - suggest a review session"),
    ("learner_inactive", lambda s: s["active_days"] <= 2, "info", "Active on 2 days or fewer - send a gentle reminder"),
    ("learner_ready_to_advance", lambda s: s["accuracy"] >= 0.9 and s["attempts"] >= 5, "info", "Consistently above 90% - ready for the next topic"),
]


def learner_stats(rows: list[dict]) -> list[dict]:
    g = defaultdict(list)
    for r in rows:
        g[r["student_id"]].append(r)
    return [{"student_id": sid, "accuracy": sum(r["score"] for r in rs) / len(rs), "attempts": len(rs), "active_days": len({r["date"] for r in rs})} for sid, rs in g.items()]


def evaluate_rules(rows: list[dict]) -> list[dict]:
    alerts = []
    for s in learner_stats(rows):
        for name, cond, severity, message in RULES:
            if cond(s):
                alerts.append({"rule": name, "student_id": s["student_id"], "severity": severity, "message": message})
    return alerts
