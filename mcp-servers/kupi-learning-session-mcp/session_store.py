"""Durable learning-session store (SQLite, stdlib only).

A learning session is one focused study block: a student working on a topic
with a goal. The store keeps:
  * sessions     - who, what topic/goal, status, progress percentage, steps done
  * interactions - the ordered tutor/student turns (as short summaries, not raw
                   student text, to minimise stored personal data)
The *session context* handed to AI tutors is a compact window: goal, topic,
progress and the last few interactions - continuity without re-sending the
whole history (token-efficient).
"""
from __future__ import annotations

import json
import os
import sqlite3
import time
import uuid
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  class_level INTEGER NOT NULL,
  subject TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  goal TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  progress REAL NOT NULL DEFAULT 0,
  steps_completed TEXT NOT NULL DEFAULT '[]',
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL,
  ended_at REAL,
  summary TEXT
);
CREATE TABLE IF NOT EXISTS interactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  role TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions(student_id, created_at);
CREATE INDEX IF NOT EXISTS idx_interactions_session ON interactions(session_id, id);
"""

MAX_SUMMARY_CHARS = 280
CONTEXT_WINDOW = 6


class SessionNotFound(KeyError):
    pass


class SessionStore:
    def __init__(self, path: str | None = None):
        self.path = path or os.environ.get("KUPI_SESSION_DB") or str(Path(os.environ.get("KUPI_MCP_DATA_DIR", ".kupi-data")) / "learning-sessions.sqlite3")
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    def _row(self, session_id: str) -> sqlite3.Row:
        row = self.db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            raise SessionNotFound(session_id)
        return row

    @staticmethod
    def _to_dict(row: sqlite3.Row) -> dict:
        d = dict(row)
        d["steps_completed"] = json.loads(d["steps_completed"])
        return d

    def create(self, student_id: str, class_level: int, subject: str, topic_id: str, goal: str) -> dict:
        now = time.time()
        sid = f"ls_{uuid.uuid4().hex[:16]}"
        self.db.execute(
            "INSERT INTO sessions (id, student_id, class_level, subject, topic_id, goal, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (sid, student_id, class_level, subject, topic_id, goal[:200], now, now),
        )
        self.db.commit()
        return self._to_dict(self._row(sid))

    def add_interaction(self, session_id: str, role: str, summary: str) -> None:
        self._row(session_id)
        self.db.execute(
            "INSERT INTO interactions (session_id, role, summary, created_at) VALUES (?,?,?,?)",
            (session_id, role, summary[:MAX_SUMMARY_CHARS], time.time()),
        )
        self.db.commit()

    def context(self, session_id: str) -> dict:
        s = self._to_dict(self._row(session_id))
        turns = self.db.execute(
            "SELECT role, summary FROM interactions WHERE session_id = ? ORDER BY id DESC LIMIT ?", (session_id, CONTEXT_WINDOW)
        ).fetchall()
        total = self.db.execute("SELECT COUNT(*) FROM interactions WHERE session_id = ?", (session_id,)).fetchone()[0]
        return {
            "session": s,
            "recent_interactions": [dict(t) for t in reversed(turns)],
            "interactions_total": total,
            "context_window": CONTEXT_WINDOW,
        }

    def update_progress(self, session_id: str, progress: float, step: str | None = None, note: str | None = None) -> dict:
        s = self._to_dict(self._row(session_id))
        if s["status"] != "active":
            raise ValueError("Session already ended")
        steps = s["steps_completed"]
        if step and step not in steps:
            steps.append(step[:80])
        new_progress = max(s["progress"], min(1.0, max(0.0, progress)))  # progress never regresses
        self.db.execute(
            "UPDATE sessions SET progress = ?, steps_completed = ?, updated_at = ? WHERE id = ?",
            (new_progress, json.dumps(steps), time.time(), session_id),
        )
        self.db.commit()
        if note:
            self.add_interaction(session_id, "tutor", note)
        return self._to_dict(self._row(session_id))

    def history(self, student_id: str, limit: int = 10) -> list[dict]:
        rows = self.db.execute(
            "SELECT * FROM sessions WHERE student_id = ? ORDER BY created_at DESC LIMIT ?", (student_id, limit)
        ).fetchall()
        return [self._to_dict(r) for r in rows]

    def end(self, session_id: str, summary: str | None = None) -> dict:
        s = self._to_dict(self._row(session_id))
        if s["status"] == "ended":
            return s
        duration_min = round((time.time() - s["created_at"]) / 60, 1)
        auto_summary = summary or f"Worked on {s['topic_id']} toward goal '{s['goal']}'; reached {round(s['progress'] * 100)}% with {len(s['steps_completed'])} steps."
        self.db.execute(
            "UPDATE sessions SET status = 'ended', ended_at = ?, updated_at = ?, summary = ? WHERE id = ?",
            (time.time(), time.time(), auto_summary[:500], session_id),
        )
        self.db.commit()
        return {**self._to_dict(self._row(session_id)), "duration_minutes": duration_min}
