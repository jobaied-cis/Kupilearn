"""Statistical analysis (stdlib): descriptive stats, per-topic summaries and a
Welch t-test to compare two cohorts (e.g. before/after an AI tutoring feature)."""
from __future__ import annotations

import math
import statistics as st
from collections import defaultdict


def describe(values: list[float]) -> dict:
    if not values:
        return {"n": 0}
    q = st.quantiles(values, n=4) if len(values) >= 2 else [values[0]] * 3
    return {"n": len(values), "mean": st.fmean(values), "std": st.pstdev(values), "p25": q[0], "median": q[1], "p75": q[2]}


def by_topic(rows: list[dict]) -> dict[str, dict]:
    groups = defaultdict(list)
    for r in rows:
        groups[r["topic_id"]].append(r["score"])
    return {k: describe(v) for k, v in sorted(groups.items())}


def welch_t(a: list[float], b: list[float]) -> dict:
    ma, mb, va, vb = st.fmean(a), st.fmean(b), st.variance(a), st.variance(b)
    se = math.sqrt(va / len(a) + vb / len(b))
    t = (ma - mb) / se if se else 0.0
    df = (va / len(a) + vb / len(b)) ** 2 / ((va / len(a)) ** 2 / (len(a) - 1) + (vb / len(b)) ** 2 / (len(b) - 1)) if se else 0.0
    return {"t": t, "df": df, "mean_diff": ma - mb}
