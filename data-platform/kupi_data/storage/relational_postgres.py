"""Relational store (PostgreSQL / Supabase) and vector store (pgvector).
Schema: supabase/migrations/0001_kupi_core.sql."""
from __future__ import annotations

import os


def connect(dsn: str | None = None):
    import psycopg

    return psycopg.connect(dsn or os.environ["DATABASE_URL"])


def insert_learning_records(rows: list[dict], dsn: str | None = None) -> int:
    with connect(dsn) as con, con.cursor() as cur:
        cur.executemany(
            """INSERT INTO learning_records (learner_id, topic_id, activity, score, duration_sec, occurred_on, source)
               VALUES (%(student_id)s, %(topic_id)s, %(activity)s, %(score)s, %(duration_sec)s, %(date)s, %(source)s)""",
            [{**r, "source": r.get("source", "app")} for r in rows],
        )
        return cur.rowcount


def upsert_rag_chunks(chunks: list[dict], dsn: str | None = None) -> int:
    """Loads chunks.jsonl rows (with 256-d embeddings) into pgvector."""
    with connect(dsn) as con, con.cursor() as cur:
        for c in chunks:
            cur.execute(
                """INSERT INTO rag_chunks (id, text, class_level, subject, chapter_id, chapter_title, embedding, embedding_model)
                   VALUES (%s, %s, %s, %s, %s, %s, %s::vector, %s)
                   ON CONFLICT (id) DO UPDATE SET text = EXCLUDED.text, embedding = EXCLUDED.embedding""",
                (c["id"], c["text"], c.get("classLevel", 6), c.get("subject", ""), c.get("chapterId", ""), c.get("chapterTitle", ""),
                 str(c["embedding"]), c.get("embedding_model", "local:hash-tf-256")),
            )
        return len(chunks)


def vector_search(embedding: list[float], limit: int = 5, dsn: str | None = None) -> list[tuple]:
    with connect(dsn) as con, con.cursor() as cur:
        cur.execute("SELECT id, similarity FROM match_rag_chunks(%s::vector, %s)", (str(embedding), limit))
        return cur.fetchall()
