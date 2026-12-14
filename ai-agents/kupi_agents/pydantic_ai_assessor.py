"""Pydantic-AI: typed answer evaluation with a validated structured output.

The assessor returns an `AnswerEvaluation` model (validated by Pydantic), so
downstream code never parses free text. A tool gives it the reference answer.

    pip install pydantic-ai
    ANTHROPIC_API_KEY=... python ai-agents/kupi_agents/pydantic_ai_assessor.py
"""
from __future__ import annotations

import os
import sys

from pydantic import BaseModel, Field

try:
    from kupi_agents.tools import check_answer
except ImportError:
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents.tools import check_answer


class AnswerEvaluation(BaseModel):
    correct: bool
    score: float = Field(ge=0, le=1)
    feedback: str = Field(description="Kind, constructive feedback for a Class 6-10 student")
    misconception: str | None = Field(default=None, description="The misconception behind a wrong answer, if any")


def build_assessor():
    from pydantic_ai import Agent

    assessor = Agent(
        os.environ.get("KUPI_PYDANTIC_AI_MODEL", "anthropic:claude-opus-5-5"),
        output_type=AnswerEvaluation,
        instructions="You grade Bangladeshi students' answers. Use the exact_match tool first, then explain any misconception kindly.",
    )

    @assessor.tool_plain
    def exact_match(expected: str, given: str) -> dict:
        """Numeric/text exact match of the student's answer against the expected answer."""
        return check_answer(expected, given)

    return assessor


def evaluate(question: str, expected: str, given: str) -> AnswerEvaluation:
    result = build_assessor().run_sync(f"Question: {question}\nExpected answer: {expected}\nStudent answer: {given}")
    return result.output


if __name__ == "__main__":
    print(evaluate("Add 1/2 + 1/3", "5/6", "2/5").model_dump_json(indent=2))
