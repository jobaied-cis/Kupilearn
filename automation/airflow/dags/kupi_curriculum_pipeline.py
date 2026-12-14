"""Apache Airflow DAG: weekly curriculum ingestion + RAG re-index + nightly-style
evaluation, and the learning-analytics pipeline.

Tasks call the same code as local runs:
  ingest_textbooks  -> scripts/rag/ingest.py (PDF → chunks + embeddings)
  export_catalog    -> npm run export:curriculum
  analytics         -> data-platform learning_analytics_pipeline
  evaluate_rag      -> npm run eval (RAGAS-style metrics + LLM-as-judge)
  notify_kupi       -> signed POST /api/webhooks/automation (analytics.snapshot)
Place this repo at KUPI_REPO on the Airflow worker.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta

from airflow.decorators import dag, task
from airflow.operators.bash import BashOperator

REPO = os.environ.get("KUPI_REPO", "/opt/kupi")


@dag(
    dag_id="kupi_curriculum_pipeline",
    schedule="0 3 * * 0",
    start_date=datetime(2026, 12, 1),
    catchup=False,
    default_args={"retries": 2, "retry_delay": timedelta(minutes=5)},
    tags=["kupi", "rag", "analytics"],
)
def kupi_curriculum_pipeline():
    ingest = BashOperator(task_id="ingest_textbooks", bash_command=f"cd {REPO} && python scripts/rag/ingest.py Book/Math_Book.pdf --class-level 6")
    export_catalog = BashOperator(task_id="export_catalog", bash_command=f"cd {REPO} && npm run export:curriculum")
    evaluate = BashOperator(task_id="evaluate_rag", bash_command=f"cd {REPO} && npm run eval")

    @task
    def analytics() -> dict:
        sys.path.insert(0, f"{REPO}/data-platform")
        from kupi_data.pipelines.learning_analytics_pipeline import build

        ctx, lineage = build().run()
        return {"rows": len(ctx["rows"]), "alerts": len(ctx["alerts"]), "run_id": lineage.run_id}

    @task
    def notify_kupi(summary: dict) -> int:
        body = json.dumps({"event": "analytics.snapshot", "source": "airflow"}).encode()
        sig = "sha256=" + hmac.new(os.environ["KUPI_WEBHOOK_SECRET"].encode(), body, hashlib.sha256).hexdigest()
        req = urllib.request.Request(f"{os.environ['KUPI_BASE_URL']}/api/webhooks/automation", data=body,
                                     headers={"content-type": "application/json", "x-kupi-signature": sig})
        with urllib.request.urlopen(req, timeout=60) as res:  # noqa: S310 - configured Kupi URL
            return res.status

    ingest >> export_catalog >> evaluate
    notify_kupi(analytics()) << export_catalog


kupi_curriculum_pipeline()
