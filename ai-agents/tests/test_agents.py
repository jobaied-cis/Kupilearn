"""Tests for the Kupi agent framework integrations.

    python -m unittest ai-agents/tests/test_agents.py

Framework-independent logic always runs; the LangGraph graph is compiled and
executed when `langgraph` is installed (no LLM key needed - nodes are deterministic).
"""
from __future__ import annotations

import importlib.util
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from kupi_agents import hermes_agent, langgraph_tutor  # noqa: E402
from kupi_agents.tools import check_answer, create_practice, explain_topic, search_curriculum  # noqa: E402


class ToolTests(unittest.TestCase):
    def test_search_and_explain_are_grounded(self):
        hits = search_curriculum("solve simple equations balancing", 6)
        self.assertEqual(hits[0]["topic_id"], "c6-math-equations")
        self.assertIn("[Source: Class 6 Science > Living World]", explain_topic("How do plants make food by photosynthesis?", 6))
        self.assertIn("not in the curriculum", explain_topic("football world cup winner", 6))

    def test_practice_and_checking(self):
        items = create_practice("c6-math-equations", 2)
        self.assertEqual(len(items), 2)
        self.assertTrue(check_answer(items[0]["answer"], f" {items[0]['answer']} ")["correct"])


class HermesTests(unittest.TestCase):
    def test_tool_loop_with_scripted_model(self):
        replies = iter([
            '<tool_call>{"name": "search_curriculum", "arguments": {"query": "LCM HCF", "class_level": 6}}</tool_call>',
            "The LCM is the least common multiple. [Source: Class 6 Mathematics]",
        ])
        seen = []

        def fake_chat(messages):
            seen.append(messages[-1])
            return next(replies)

        answer = hermes_agent.run("What is LCM?", chat=fake_chat)
        self.assertIn("least common multiple", answer)
        tool_msg = seen[1]["content"]
        self.assertIn("<tool_response>", tool_msg)
        self.assertIn("c6-math-factors", tool_msg)
        self.assertIn("<tools>", hermes_agent.system_prompt(hermes_agent.TOOL_FUNCTIONS))
        self.assertEqual(json.loads(json.dumps(hermes_agent.parse_tool_calls('<tool_call>{"name":"x","arguments":{}}</tool_call>'))), [{"name": "x", "arguments": {}}])


@unittest.skipUnless(importlib.util.find_spec("langgraph"), "langgraph not installed")
class LangGraphTests(unittest.TestCase):
    def test_graph_routes_explain_and_practice(self):
        state = langgraph_tutor.run("Explain how to solve simple equations and give me practice questions", 6)
        self.assertEqual(state["intent"], "both")
        self.assertIn("Solving Simple Equations", state["answer"])
        self.assertEqual(len(state["practice"]), 3)


if __name__ == "__main__":
    unittest.main()
