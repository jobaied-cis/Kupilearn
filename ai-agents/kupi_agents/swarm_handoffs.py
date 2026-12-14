"""OpenAI Swarm: lightweight agent handoffs (triage → tutor / assessor).

    pip install git+https://github.com/openai/swarm.git
    OPENAI_API_KEY=... python ai-agents/kupi_agents/swarm_handoffs.py "Explain fractions"
"""
from __future__ import annotations

import sys

try:
    from kupi_agents.tools import create_practice, explain_topic, search_curriculum
except ImportError:
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents.tools import create_practice, explain_topic, search_curriculum


def build_agents():
    from swarm import Agent

    def explain(question: str, context_variables: dict) -> str:
        """Explain the question for the student's class level."""
        return explain_topic(question, int(context_variables.get("class_level", 6)))

    def practice(query: str, context_variables: dict) -> str:
        """Find the topic and create practice questions (answers hidden)."""
        hits = search_curriculum(query, int(context_variables.get("class_level", 6)), limit=1)
        if not hits:
            return "No matching curriculum topic."
        return "\n".join(q["question"] for q in create_practice(hits[0]["topic_id"]))

    tutor = Agent(name="Kupi Tutor", instructions="Explain clearly and kindly. Use the explain tool.", functions=[explain])
    assessor = Agent(name="Kupi Assessor", instructions="Create practice using the practice tool.", functions=[practice])

    def transfer_to_tutor():
        """Hand off to the tutor for explanations."""
        return tutor

    def transfer_to_assessor():
        """Hand off to the assessor for practice and quizzes."""
        return assessor

    triage = Agent(name="Kupi Triage", instructions="Decide whether the student wants an explanation or practice, then hand off.", functions=[transfer_to_tutor, transfer_to_assessor])
    return triage


def run(question: str, class_level: int = 6) -> str:
    from swarm import Swarm

    response = Swarm().run(agent=build_agents(), messages=[{"role": "user", "content": question}], context_variables={"class_level": class_level})
    return response.messages[-1]["content"]


if __name__ == "__main__":
    print(run(" ".join(sys.argv[1:]) or "Explain fractions"))
