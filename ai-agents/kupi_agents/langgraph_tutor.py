"""LangGraph tutor: graph-based orchestration of Kupi's tutoring workflow.

    classify ──explain──▶ retrieve ─▶ explain ─▶ (practice?) ─▶ END
             └─practice─▶ retrieve ─▶ practice ─▶ END

Nodes are plain functions over a typed state; conditional edges route on the
classified intent. Run: python ai-agents/kupi_agents/langgraph_tutor.py "Explain LCM and give practice"
"""
from __future__ import annotations

import re
import sys
from typing import TypedDict

try:
    from kupi_agents.tools import create_practice, explain_topic, search_curriculum
except ImportError:  # executed as a script
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents.tools import create_practice, explain_topic, search_curriculum


class TutorState(TypedDict, total=False):
    question: str
    class_level: int
    intent: str
    topic: dict | None
    answer: str
    practice: list[dict]


def classify(state: TutorState) -> TutorState:
    q = state["question"].lower()
    wants_practice = bool(re.search(r"practice|quiz|exercise|questions?|অনুশীলন", q))
    wants_explain = bool(re.search(r"explain|what|how|why|teach|কী|কেন|কীভাবে", q))
    return {"intent": "both" if wants_practice and wants_explain else "practice" if wants_practice else "explain"}


def retrieve(state: TutorState) -> TutorState:
    hits = search_curriculum(state["question"], state.get("class_level", 6), limit=1)
    return {"topic": hits[0] if hits else None}


def explain(state: TutorState) -> TutorState:
    return {"answer": explain_topic(state["question"], state.get("class_level", 6))}


def practice(state: TutorState) -> TutorState:
    topic = state.get("topic")
    return {"practice": create_practice(topic["topic_id"]) if topic else []}


def build_graph():
    from langgraph.graph import END, START, StateGraph

    builder = StateGraph(TutorState)
    builder.add_node("classify", classify)
    builder.add_node("retrieve", retrieve)
    builder.add_node("explain", explain)
    builder.add_node("practice", practice)
    builder.add_edge(START, "classify")
    builder.add_edge("classify", "retrieve")
    builder.add_conditional_edges("retrieve", lambda s: "practice" if s["intent"] == "practice" else "explain", {"explain": "explain", "practice": "practice"})
    builder.add_conditional_edges("explain", lambda s: "practice" if s["intent"] == "both" else "end", {"practice": "practice", "end": END})
    builder.add_edge("practice", END)
    return builder.compile()


def run(question: str, class_level: int = 6) -> TutorState:
    return build_graph().invoke({"question": question, "class_level": class_level})


if __name__ == "__main__":
    print(run(" ".join(sys.argv[1:]) or "Explain how to find the LCM and give me practice"))
