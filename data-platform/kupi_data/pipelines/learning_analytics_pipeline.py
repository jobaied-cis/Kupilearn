"""The Kupi learning-analytics pipeline:
acquire (synthetic or uploaded) → clean → validate → statistics → segments → forecast → alerts.
Run: python -m kupi_data.pipelines.learning_analytics_pipeline (from data-platform/)."""
from __future__ import annotations

import json

from kupi_data.acquisition.synthetic import learning_records
from kupi_data.insights.clustering import segment_learners
from kupi_data.insights.forecasting import forecast
from kupi_data.insights.rules import evaluate_rules
from kupi_data.insights.statistics import by_topic
from kupi_data.parsing.cleaning import clean_record, dedupe
from kupi_data.parsing.schema import validate_records
from kupi_data.pipelines.orchestration import Pipeline, Step


def build(rows: list[dict] | None = None) -> Pipeline:
    def acquire(ctx):
        return {"rows": rows if rows is not None else learning_records()}

    def clean(ctx):
        return {"rows": dedupe([clean_record(r) for r in ctx["rows"]], ("student_id", "topic_id", "activity", "date", "score"))}

    def validate(ctx):
        ok, errors = validate_records(ctx["rows"])
        return {"rows": [r.model_dump() for r in ok], "rejected": errors}

    return Pipeline("learning_analytics", [
        Step("acquire", acquire),
        Step("clean", clean, ["acquire"]),
        Step("validate", validate, ["clean"]),
        Step("statistics", lambda c: {"topic_stats": by_topic(c["rows"])}, ["validate"]),
        Step("segments", lambda c: {"segments": segment_learners(c["rows"])}, ["validate"]),
        Step("forecast", lambda c: {"forecast": forecast(c["rows"])}, ["validate"]),
        Step("alerts", lambda c: {"alerts": evaluate_rules(c["rows"])}, ["validate"]),
    ])


if __name__ == "__main__":
    ctx, lineage = build().run()
    print(json.dumps({"rows": len(ctx["rows"]), "forecast": ctx["forecast"], "alerts": len(ctx["alerts"])}, indent=2))
    print(lineage.to_json())
