"""Forecasting daily learning activity: Prophet or statsmodels Holt-Winters
when installed, else a pure-Python Holt linear trend (same as src/lib/data/analytics.ts)."""
from __future__ import annotations

from collections import Counter


def daily_counts(rows: list[dict]) -> list[tuple[str, int]]:
    return sorted(Counter(r["date"] for r in rows).items())


def holt(series: list[float], horizon: int, alpha: float = 0.5, beta: float = 0.3) -> list[float]:
    level, trend = series[0], (series[1] - series[0]) if len(series) > 1 else 0.0
    for x in series[1:]:
        prev = level
        level = alpha * x + (1 - alpha) * (level + trend)
        trend = beta * (level - prev) + (1 - beta) * trend
    return [max(0.0, level + (h + 1) * trend) for h in range(horizon)]


def forecast(rows: list[dict], horizon: int = 7, engine: str = "auto") -> dict:
    series = daily_counts(rows)
    values = [float(v) for _, v in series]
    if engine in ("auto", "prophet"):
        try:
            import pandas as pd
            from prophet import Prophet

            m = Prophet(weekly_seasonality=True, daily_seasonality=False).fit(pd.DataFrame({"ds": [d for d, _ in series], "y": values}))
            fc = m.predict(m.make_future_dataframe(periods=horizon)).tail(horizon)
            return {"engine": "prophet", "forecast": fc["yhat"].clip(lower=0).round(2).tolist()}
        except ImportError:
            pass
    if engine in ("auto", "statsmodels"):
        try:
            from statsmodels.tsa.holtwinters import ExponentialSmoothing

            fit = ExponentialSmoothing(values, trend="add").fit()
            return {"engine": "statsmodels", "forecast": [round(max(0, v), 2) for v in fit.forecast(horizon)]}
        except ImportError:
            pass
    return {"engine": "holt-python", "forecast": [round(v, 2) for v in holt(values, horizon)]}
