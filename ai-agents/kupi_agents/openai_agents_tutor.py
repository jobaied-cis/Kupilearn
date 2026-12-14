"""OpenAI Agents SDK: triage agent with handoffs to a tutor and an assessor.

    pip install openai-agents
    OPENAI_API_KEY=... python ai-agents/kupi_agents/openai_agents_tutor.py "Give me practice on equations"
"""
from __future__ import annotations

import os
import sys

try:
    from kupi_agents import tools as kupi_tools
except ImportError:
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents import tools as kupi_tools


def build_agents():
    from agents import Agent, function_tool

    @function_tool
    def search_curriculum(query: str, class_level: int = 6) -> list[dict]:
        """Search NCTB curriculum topics for a class level."""
        return kupi_tools.search_curriculum(query, class_level)

    @function_tool
    def explain_topic(question: str, class_level: int = 6) -> str:
        """Explain a curriculum question, grounded in the curriculum with a source citation."""
        return kupi_tools.explain_topic(question, class_level)

    @function_tool
    def create_practice(topic_id: str, count: int = 3) -> list[dict]:
        """Create practice questions for a curriculum topic id."""
        return kupi_tools.create_practice(topic_id, count)

    model = os.environ.get("KUPI_OPENAI_AGENTS_MODEL", "gpt-5-mini")
    tutor = Agent(name="Kupi Tutor", model=model, instructions="Explain simply for a Bangladeshi student, cite the curriculum source.", tools=[search_curriculum, explain_topic])
    assessor = Agent(name="Kupi Assessor", model=model, instructions="Find the topic, then create 3 practice questions. Do not reveal answers.", tools=[search_curriculum, create_practice])
    triage = Agent(
        name="Kupi Triage",
        model=model,
        instructions="Route explanation requests to Kupi Tutor and practice/quiz requests to Kupi Assessor.",
        handoffs=[tutor, assessor],
    )
    return triage


def run(question: str) -> str:
    from agents import Runner

    return str(Runner.run_sync(build_agents(), question).final_output)


if __name__ == "__main__":
    print(run(" ".join(sys.argv[1:]) or "Give me practice on simple equations"))
