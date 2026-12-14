"""Google ADK (Agent Development Kit): Gemini tutor agent with Kupi tools.

Follows the ADK convention of a module-level `root_agent`, so it also works
with `adk web` / `adk run`. `run()` drives it with an in-memory session.

    pip install google-adk
    GOOGLE_API_KEY=... python ai-agents/kupi_agents/google_adk_agent.py "ভগ্নাংশ কী?"
"""
from __future__ import annotations

import asyncio
import os
import sys

try:
    from kupi_agents.tools import create_practice, explain_topic, search_curriculum
except ImportError:
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents.tools import create_practice, explain_topic, search_curriculum

INSTRUCTION = (
    "You are Kupi, an AI teacher for the Bangladesh NCTB curriculum. Reply in the student's language "
    "(Bengali or English). Always call search_curriculum or explain_topic before answering, and cite the source."
)


def build_root_agent():
    from google.adk.agents import Agent

    return Agent(
        name="kupi_tutor",
        model=os.environ.get("KUPI_ADK_MODEL", "gemini-2.5-flash"),
        description="Curriculum-grounded tutor for Bangladeshi students.",
        instruction=INSTRUCTION,
        tools=[search_curriculum, explain_topic, create_practice],
    )


async def run(question: str) -> str:
    from google.adk.runners import Runner
    from google.adk.sessions import InMemorySessionService
    from google.genai import types

    sessions = InMemorySessionService()
    session = await sessions.create_session(app_name="kupi", user_id="student")
    runner = Runner(agent=build_root_agent(), app_name="kupi", session_service=sessions)
    final = ""
    async for event in runner.run_async(user_id="student", session_id=session.id, new_message=types.Content(role="user", parts=[types.Part(text=question)])):
        if event.is_final_response() and event.content and event.content.parts:
            final = event.content.parts[0].text or ""
    return final


try:  # ADK CLI discovers `root_agent`
    root_agent = build_root_agent()
except ImportError:
    root_agent = None

if __name__ == "__main__":
    print(asyncio.run(run(" ".join(sys.argv[1:]) or "ভগ্নাংশ কী?")))
