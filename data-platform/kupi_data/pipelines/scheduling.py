"""Scheduling / triggers: cron-style schedule definitions shared by the local
scheduler, Airflow (automation/airflow) and Vercel Cron (vercel.json)."""
from __future__ import annotations

import threading
import time
from typing import Callable

SCHEDULES = {
    "learning_analytics": "0 2 * * *",      # nightly analytics + alerts (also Vercel Cron /api/cron/daily-digest)
    "curriculum_ingestion": "0 3 * * 0",    # weekly textbook/resource ingestion + RAG re-index
    "eval_regression": "30 3 * * *",        # nightly RAG/LLM regression evaluation
}


def every(seconds: float, fn: Callable[[], None], stop: threading.Event) -> threading.Thread:
    """Simple interval trigger for local development."""
    def loop():
        while not stop.is_set():
            fn()
            stop.wait(seconds)
    t = threading.Thread(target=loop, daemon=True)
    t.start()
    return t
