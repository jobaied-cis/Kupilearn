"""Data warehouse (DuckDB): analytical SQL over learning records and Parquet
exports; also the source for Metabase/Dash reports."""
from __future__ import annotations

import os


class LearningWarehouse:
    def __init__(self, path: str | None = None):
        import duckdb

        self.con = duckdb.connect(path or os.environ.get("KUPI_DUCKDB_PATH", ":memory:"))
        self.con.execute("""CREATE TABLE IF NOT EXISTS learning_records (
            student_id VARCHAR, class_level INTEGER, topic_id VARCHAR, activity VARCHAR,
            score DOUBLE, duration_sec INTEGER, date DATE, source VARCHAR DEFAULT 'app')""")

    def load(self, rows: list[dict]) -> int:
        self.con.executemany(
            "INSERT INTO learning_records VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [(r["student_id"], r["class_level"], r["topic_id"], r["activity"], r["score"], r["duration_sec"], r["date"], r.get("source", "app")) for r in rows],
        )
        return len(rows)

    def topic_report(self) -> list[tuple]:
        return self.con.execute("""SELECT topic_id, count(*) AS attempts, round(avg(score), 3) AS mean_score,
                                   round(quantile_cont(score, 0.5), 3) AS median FROM learning_records
                                   GROUP BY topic_id ORDER BY mean_score""").fetchall()

    def export_parquet(self, path: str) -> None:
        self.con.execute(f"COPY learning_records TO '{path}' (FORMAT PARQUET)")
