#!/usr/bin/env python3
"""kupi-assessment-mcp - AI-assisted assessments and practice (Python / MCP SDK v2, MCPServer).

Tools:
  get_assessment_questions  generate an assessment for a topic (answers kept server-side)
  create_practice_activity  generate a low-stakes practice set for a student
  submit_student_answer     store and grade one answer
  evaluate_response         evaluate an answer without storing it (instant check, misconception detection)
  get_assessment_feedback   score, per-question feedback, misconceptions and next steps

Run:
  python mcp-servers/kupi-assessment-mcp/server.py                     # stdio
  python mcp-servers/kupi-assessment-mcp/server.py --transport=http    # Streamable HTTP :3103/mcp
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Annotated, Literal

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from mcp.server.mcpserver import MCPServer  # noqa: E402  (MCP Python SDK v2)
from pydantic import Field  # noqa: E402

from assessment_engine import AssessmentStore, evaluate  # noqa: E402
from python_shared.curriculum import find_topic  # noqa: E402
from python_shared.security import ToolError, run_server, secure_tool  # noqa: E402

SERVER_NAME = "kupi-assessment-mcp"
mcp = MCPServer(SERVER_NAME, version="1.0.0")
store = AssessmentStore()

StudentId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{3,64}$")]
AssessmentId = Annotated[str, Field(pattern=r"^as_[0-9a-f]{16}$")]
ClassLevel = Annotated[int, Field(ge=6, le=10)]
Difficulty = Literal["easy", "medium", "hard"]


def _topic(class_level: int, topic_id: str) -> dict:
    topic = find_topic(class_level, topic_id)
    if topic is None:
        raise ToolError("TOPIC_NOT_FOUND", f"Unknown topic {topic_id} for class {class_level}")
    return topic


def _lookup(fn, *args):
    try:
        return fn(*args)
    except KeyError as exc:
        raise ToolError("NOT_FOUND", f"Unknown assessment or question: {exc}") from exc


@mcp.tool()
@secure_tool(SERVER_NAME, "teacher")
def get_assessment_questions(class_level: ClassLevel, topic_id: Annotated[str, Field(max_length=64)],
                             count: Annotated[int, Field(ge=1, le=20)] = 5, difficulty: Difficulty = "medium") -> dict:
    """Generate a graded assessment for a curriculum topic. Answer keys are stored server-side only."""
    return store.create("assessment", class_level, _topic(class_level, topic_id), count, difficulty, None)


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def create_practice_activity(student_id: StudentId, class_level: ClassLevel, topic_id: Annotated[str, Field(max_length=64)],
                             count: Annotated[int, Field(ge=1, le=10)] = 3, difficulty: Difficulty = "easy") -> dict:
    """Create a low-stakes practice activity for a student on a topic."""
    return store.create("practice", class_level, _topic(class_level, topic_id), count, difficulty, student_id)


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def submit_student_answer(assessment_id: AssessmentId, question_id: Annotated[str, Field(pattern=r"^q\d{1,2}$")],
                          student_id: StudentId, answer: Annotated[str, Field(min_length=1, max_length=500)]) -> dict:
    """Submit and grade one answer; the result is stored for feedback."""
    return _lookup(store.submit, assessment_id, question_id, student_id, answer)


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def evaluate_response(assessment_id: AssessmentId, question_id: Annotated[str, Field(pattern=r"^q\d{1,2}$")],
                      answer: Annotated[str, Field(min_length=1, max_length=500)]) -> dict:
    """Evaluate an answer without storing it: correctness, score, feedback and misconception (if any)."""
    return evaluate(_lookup(store.question, assessment_id, question_id), answer)


@mcp.tool()
@secure_tool(SERVER_NAME, "student")
def get_assessment_feedback(assessment_id: AssessmentId, student_id: StudentId) -> dict:
    """Constructive feedback for a student's attempt: score, level, per-question notes, misconceptions, next steps."""
    return _lookup(store.feedback, assessment_id, student_id)


if __name__ == "__main__":
    run_server(mcp, default_port=3103)
