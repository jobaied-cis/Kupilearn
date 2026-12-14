#!/usr/bin/env python3
"""kupi-learning-session-mcp - AI-powered learning session management (Python / MCP SDK v2, MCPServer).

Tools:
  create_learning_session   start a focused study session on a curriculum topic
  get_session_context       compact context window for an AI tutor (goal, progress, recent turns)
  update_session_progress   record progress / completed steps (progress never regresses)
  retrieve_session_history  a student's previous sessions, newest first
  end_learning_session      close a session with a summary

Run:
  python mcp-servers/kupi-learning-session-mcp/server.py                     # stdio
  python mcp-servers/kupi-learning-session-mcp/server.py --transport=http    # Streamable HTTP :3102/mcp
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Annotated, Literal

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from mcp.server.mcpserver import MCPServer  # noqa: E402  (MCP Python SDK v2)
from pydantic import Field  # noqa: E402

from python_shared.curriculum import find_topic  # noqa: E402
from python_shared.security import ToolError, run_server, secure_tool  # noqa: E402
from session_store import SessionNotFound, SessionStore  # noqa: E402

SERVER_NAME = "kupi-learning-session-mcp"
mcp = MCPServer(SERVER_NAME, version="1.0.0")
store = SessionStore()

StudentId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{3,64}$", description="Pseudonymous student id")]
SessionId = Annotated[str, Field(pattern=r"^ls_[0-9a-f]{16}$")]


def _require(session_id: str):
    try:
        return store.context(session_id)
    except SessionNotFound as exc:
        raise ToolError("SESSION_NOT_FOUND", f"Unknown session {session_id}") from exc


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def create_learning_session(
    student_id: StudentId,
    class_level: Annotated[int, Field(ge=6, le=10)],
    topic_id: Annotated[str, Field(min_length=1, max_length=64)],
    goal: Annotated[str, Field(min_length=3, max_length=200)] = "Understand the topic",
) -> dict:
    """Start a learning session for a student on an NCTB curriculum topic."""
    topic = find_topic(class_level, topic_id)
    if topic is None:
        raise ToolError("TOPIC_NOT_FOUND", f"Unknown topic {topic_id} for class {class_level}")
    session = store.create(student_id, class_level, topic["subject"], topic_id, goal)
    store.add_interaction(session["id"], "system", f"Session started: {topic['title']} - objective: {topic['objective']}")
    return {"session": session, "topic": {"title": topic["title"], "objective": topic["objective"], "keyTerms": topic["keyTerms"]}}


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def get_session_context(session_id: SessionId) -> dict:
    """Return the compact session context (goal, progress, last interactions) for an AI tutor."""
    return _require(session_id)


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def update_session_progress(
    session_id: SessionId,
    progress: Annotated[float, Field(ge=0, le=1, description="Fraction of the session goal achieved")],
    step: Annotated[str | None, Field(max_length=80)] = None,
    note: Annotated[str | None, Field(max_length=280, description="Short tutor-side summary of what happened")] = None,
    role: Literal["tutor", "student"] = "tutor",
) -> dict:
    """Record progress and an optional completed step / interaction summary."""
    _require(session_id)
    try:
        updated = store.update_progress(session_id, progress, step, None)
    except ValueError as exc:
        raise ToolError("SESSION_ENDED", str(exc)) from exc
    if note:
        store.add_interaction(session_id, role, note)
    return updated


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def retrieve_session_history(student_id: StudentId, limit: Annotated[int, Field(ge=1, le=50)] = 10) -> dict:
    """List a student's previous learning sessions, newest first."""
    sessions = store.history(student_id, limit)
    return {"student_id": student_id, "count": len(sessions), "sessions": sessions}


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def end_learning_session(session_id: SessionId, summary: Annotated[str | None, Field(max_length=500)] = None) -> dict:
    """End a learning session and store its summary."""
    _require(session_id)
    return store.end(session_id, summary)


if __name__ == "__main__":
    run_server(mcp, default_port=3102)
