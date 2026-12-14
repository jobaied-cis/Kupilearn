"""AutoGen (Microsoft) conversational multi-agent classroom.

A teacher agent (with Kupi curriculum tools) and a curious classmate agent
discuss the student's question in a round-robin group chat until the teacher
says LESSON_DONE. Mirrors Kupi's multi-agent classroom (src/lib/classroom).

    pip install "autogen-agentchat" "autogen-ext[openai]"
    OPENAI_API_KEY=... python ai-agents/kupi_agents/autogen_classroom.py "What is a ratio?"
"""
from __future__ import annotations

import asyncio
import os
import sys

try:
    from kupi_agents.tools import explain_topic, search_curriculum
except ImportError:
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents.tools import explain_topic, search_curriculum

TEACHER_PROMPT = (
    "You are Kupi, a patient teacher for Bangladeshi Class 6-10 students (NCTB curriculum). "
    "Use the search_curriculum and explain_topic tools, keep answers short, cite the source, "
    "and say LESSON_DONE when the student's question is fully answered."
)
CLASSMATE_PROMPT = (
    "You are Rafi, a curious Class 6 classmate. Ask ONE short follow-up question a real student "
    "would ask, or state a common misconception so the teacher can correct it. Never give the final answer."
)


def build_team(model: str | None = None):
    from autogen_agentchat.agents import AssistantAgent
    from autogen_agentchat.conditions import MaxMessageTermination, TextMentionTermination
    from autogen_agentchat.teams import RoundRobinGroupChat
    from autogen_ext.models.openai import OpenAIChatCompletionClient

    client = OpenAIChatCompletionClient(model=model or os.environ.get("KUPI_AUTOGEN_MODEL", "gpt-5-mini"))
    teacher = AssistantAgent("kupi_teacher", model_client=client, system_message=TEACHER_PROMPT, tools=[search_curriculum, explain_topic])
    classmate = AssistantAgent("classmate_rafi", model_client=client, system_message=CLASSMATE_PROMPT)
    termination = TextMentionTermination("LESSON_DONE") | MaxMessageTermination(8)
    return RoundRobinGroupChat([teacher, classmate], termination_condition=termination), client


async def run(question: str) -> list[str]:
    team, client = build_team()
    try:
        result = await team.run(task=question)
        return [f"{m.source}: {getattr(m, 'content', '')}" for m in result.messages]
    finally:
        await client.close()


if __name__ == "__main__":
    for line in asyncio.run(run(" ".join(sys.argv[1:]) or "What is a ratio?")):
        print(line)
