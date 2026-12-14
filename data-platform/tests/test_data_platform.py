"""Tests for the Kupi data platform (stdlib + pydantic paths).

    python -m unittest data-platform/tests/test_data_platform.py
"""
from __future__ import annotations

import asyncio
import sys
import unittest
from email.message import EmailMessage
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from kupi_data.acquisition.email_inbound import parse_inbound  # noqa: E402
from kupi_data.acquisition.synthetic import learning_records  # noqa: E402
from kupi_data.insights.clustering import segment_learners  # noqa: E402
from kupi_data.insights.forecasting import forecast, holt  # noqa: E402
from kupi_data.insights.rules import evaluate_rules  # noqa: E402
from kupi_data.insights.statistics import by_topic, welch_t  # noqa: E402
from kupi_data.parsing.cleaning import clean_record, detect_language  # noqa: E402
from kupi_data.parsing.formatters import to_csv, to_markdown_table, to_rag_chunks  # noqa: E402
from kupi_data.parsing.parsers import parse_csv, parse_html, parse_markdown  # noqa: E402
from kupi_data.parsing.schema import validate_records  # noqa: E402
from kupi_data.pipelines.learning_analytics_pipeline import build  # noqa: E402
from kupi_data.pipelines.orchestration import Pipeline, Step  # noqa: E402
from kupi_data.pipelines.streaming import SlidingWindowAggregator, consume  # noqa: E402
from kupi_data.storage.cache_redis import Cache  # noqa: E402


class ParsingTests(unittest.TestCase):
    def test_csv_clean_validate(self):
        rows = parse_csv("Student ID,classLevel,topicId,activity,score,durationSec,date\nstu_1,6,c6-math-area,Quiz,85%,300,০১/১২/২০২৬\nbad id!,6,x,quiz,0.5,1,2026-12-01\n")
        cleaned = [clean_record(r) for r in rows]
        self.assertEqual(cleaned[0]["score"], 0.85)
        self.assertEqual(cleaned[0]["date"], "2026-12-01")
        ok, errors = validate_records(cleaned)
        self.assertEqual(len(ok), 1)
        self.assertEqual(errors[0]["row"], 2)

    def test_html_markdown_formats(self):
        html = parse_html("<html><script>x</script><h1>Fractions</h1><p>A fraction is part of a whole.</p></html>")
        self.assertEqual(html["headings"], ["Fractions"])
        self.assertNotIn("x", html["text"].split())
        md = parse_markdown("# Ch 1\n| a | b |\n|---|---|\n| 1 | 2 |\n")
        self.assertEqual(md["rows"], [{"a": "1", "b": "2"}])
        self.assertEqual(detect_language("ভগ্নাংশ কী?"), "bn")
        self.assertIn("| a | b |", to_markdown_table([{"a": 1, "b": 2}]))
        self.assertTrue(to_csv([{"a": 1}]).startswith("a"))
        chunks = to_rag_chunks({"id": "r1", "class_level": 6, "subject": "Math", "title": "T", "text": "p1\n\n" + "x" * 1300, "source": "s"})
        self.assertEqual(len(chunks), 2)

    def test_email_inbound(self):
        msg = EmailMessage()
        msg["From"] = "teacher@school.edu.bd"
        msg["Subject"] = "Marks"
        msg.set_content("Attached marks")
        msg.add_attachment(b"student_id,score\nstu_1,0.9\n", maintype="text", subtype="csv", filename="marks.csv")
        parsed = parse_inbound(msg.as_bytes(), allowed_domains=("school.edu.bd",))
        self.assertEqual(parsed["attachments"][0]["filename"], "marks.csv")
        with self.assertRaises(PermissionError):
            parse_inbound(msg.as_bytes(), allowed_domains=("other.org",))


class InsightTests(unittest.TestCase):
    rows = learning_records()

    def test_statistics_segments_forecast_rules(self):
        stats = by_topic(self.rows)
        self.assertIn("c6-math-area", stats)
        self.assertGreater(welch_t([0.9, 0.8, 0.85], [0.4, 0.5, 0.45])["t"], 0)
        segs = segment_learners(self.rows)
        self.assertTrue({"confident", "steady", "needs_support"} & {s["segment"] for s in segs})
        self.assertEqual(len(forecast(self.rows, engine="holt")["forecast"]), 7)
        self.assertEqual(holt([1, 2, 3, 4], 2)[0] > 4, True)
        self.assertTrue(all(a["rule"] for a in evaluate_rules(self.rows)))


class PipelineTests(unittest.TestCase):
    def test_learning_analytics_pipeline_with_lineage(self):
        ctx, lineage = build().run()
        self.assertEqual([s.status for s in lineage.steps], ["ok"] * 7)
        self.assertGreater(len(ctx["rows"]), 100)
        self.assertIn("forecast", ctx)

    def test_failed_step_is_retried_and_recorded(self):
        calls = {"n": 0}

        def flaky(ctx):
            calls["n"] += 1
            raise RuntimeError("boom")

        _, lineage = Pipeline("p", [Step("flaky", flaky, retries=2)]).run()
        self.assertEqual(calls["n"], 3)
        self.assertEqual(lineage.steps[0].status, "failed")

    def test_streaming_alert(self):
        alerts = []

        async def main():
            q: asyncio.Queue = asyncio.Queue()
            for _ in range(12):
                q.put_nowait({"topic_id": "c6-math-fractions", "score": 0.1})
            q.put_nowait(None)

            async def on_alert(a):
                alerts.append(a)

            await consume(q, SlidingWindowAggregator(min_events=10), on_alert)

        asyncio.run(main())
        self.assertEqual(alerts[0]["alert"], "class_struggling_now")

    def test_cache_memory_fallback(self):
        c = Cache(url="redis://127.0.0.1:1/0")
        c.set("k", {"v": 1})
        self.assertEqual(c.get("k"), {"v": 1})


if __name__ == "__main__":
    unittest.main()
