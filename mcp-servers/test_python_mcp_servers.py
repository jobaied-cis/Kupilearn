"""Tests for the Python MCP servers (kupi-learning-session-mcp, kupi-assessment-mcp).

    python -m unittest mcp-servers/test_python_mcp_servers.py

Store/engine tests are stdlib-only. The protocol tests connect a real MCP
client (mcp.Client, SDK v2) to each MCPServer in-process and run when the `mcp`
package is installed (pip install -r mcp-servers/requirements.txt).
"""
from __future__ import annotations

import asyncio
import importlib.util
import json
import os
import sys
import unittest
from pathlib import Path

os.environ["KUPI_LOG_SILENT"] = "true"
os.environ["KUPI_SESSION_DB"] = ":memory:"
os.environ["KUPI_ASSESSMENT_DB"] = ":memory:"
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / "kupi-learning-session-mcp"), str(HERE / "kupi-assessment-mcp")]

from assessment_engine import AssessmentStore, detect_misconception, evaluate, generate_questions  # noqa: E402
from python_shared.curriculum import find_topic  # noqa: E402
from python_shared.security import Principal, TokenBucket, authenticate_bearer, secure_tool, set_principal  # noqa: E402
from session_store import SessionStore  # noqa: E402

HAS_MCP = importlib.util.find_spec("mcp") is not None


class SessionStoreTests(unittest.TestCase):
    def test_full_session_lifecycle(self):
        store = SessionStore(":memory:")
        s = store.create("stu_001", 6, "Mathematics", "c6-math-equations", "Solve simple equations")
        store.add_interaction(s["id"], "tutor", "Explained balancing")
        store.update_progress(s["id"], 0.5, step="balance both sides")
        updated = store.update_progress(s["id"], 0.3, step="verify")  # progress never regresses
        self.assertEqual(updated["progress"], 0.5)
        self.assertEqual(updated["steps_completed"], ["balance both sides", "verify"])
        ctx = store.context(s["id"])
        self.assertEqual(ctx["interactions_total"], 1)
        ended = store.end(s["id"])
        self.assertEqual(ended["status"], "ended")
        self.assertIn("50%", ended["summary"])
        self.assertEqual(len(store.history("stu_001")), 1)
        with self.assertRaises(ValueError):
            store.update_progress(s["id"], 0.9)


class AssessmentEngineTests(unittest.TestCase):
    def setUp(self):
        self.topic = find_topic(6, "c6-math-fractions")

    def test_generates_questions_without_leaking_answers(self):
        store = AssessmentStore(":memory:")
        a = store.create("assessment", 6, self.topic, 5, "medium", None, seed="fixed")
        self.assertEqual(len(a["questions"]), 5)
        for q in a["questions"]:
            self.assertNotIn("answer", q)

    def test_detects_fraction_misconception(self):
        q = generate_questions(self.topic, 1, "easy", "seed")[0]
        m = q["meta"]
        wrong = f"{m['n1'] + m['n2']}/{m['d1'] + m['d2']}"
        self.assertIn("denominators", detect_misconception(q, wrong))
        self.assertTrue(evaluate(q, q["answer"])["correct"])

    def test_feedback_summarises_attempt(self):
        store = AssessmentStore(":memory:")
        a = store.create("practice", 6, self.topic, 3, "easy", "stu_002", seed="s")
        key = store.questions(a["assessment_id"])
        store.submit(a["assessment_id"], "q1", "stu_002", key[0]["answer"])
        store.submit(a["assessment_id"], "q2", "stu_002", "0")
        fb = store.feedback(a["assessment_id"], "stu_002")
        self.assertEqual(fb["answered"], 2)
        self.assertEqual(fb["unanswered"], ["q3"])
        self.assertIn(fb["level"], {"developing", "good", "excellent"})


class SecurityTests(unittest.TestCase):
    def test_bearer_auth_and_rbac(self):
        env = {"KUPI_MCP_TOKENS": "teacher-token-0123456789:teacher"}
        self.assertEqual(authenticate_bearer("Bearer teacher-token-0123456789", env).role, "teacher")
        self.assertIsNone(authenticate_bearer("Bearer nope-nope-nope-nope", env))

        @secure_tool("test", "teacher")
        def write_tool():
            return 1

        set_principal(Principal("s", "student"))
        self.assertEqual(write_tool()["error"]["code"], "FORBIDDEN")
        set_principal(Principal("t", "teacher"))
        self.assertEqual(write_tool(), {"ok": True, "data": 1})

    def test_rate_limiter(self):
        bucket = TokenBucket(capacity=2, refill_per_sec=0, clock=lambda: 0.0)
        self.assertEqual([bucket.take("c") for _ in range(3)], [True, True, False])


@unittest.skipUnless(HAS_MCP, "mcp package not installed")
class McpProtocolTests(unittest.TestCase):
    def _call(self, server_module, calls):
        from mcp import Client

        async def run():
            async with Client(server_module.mcp) as client:
                tools = sorted(t.name for t in (await client.list_tools()).tools)
                results = []
                for name, args in calls(results):
                    res = await client.call_tool(name, args)
                    results.append(json.loads(res.content[0].text))
                return tools, results

        return asyncio.run(run())

    def test_learning_session_server(self):
        set_principal(Principal("stdio", "teacher"))
        spec = importlib.util.spec_from_file_location("ls_server", HERE / "kupi-learning-session-mcp" / "server.py")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        def calls(results):
            yield "create_learning_session", {"student_id": "stu_100", "class_level": 6, "topic_id": "c6-math-equations"}
            sid = results[0]["data"]["session"]["id"]
            yield "update_session_progress", {"session_id": sid, "progress": 0.6, "step": "isolate x"}
            yield "get_session_context", {"session_id": sid}
            yield "end_learning_session", {"session_id": sid}
            yield "retrieve_session_history", {"student_id": "stu_100"}

        tools, results = self._call(mod, calls)
        self.assertEqual(tools, ["create_learning_session", "end_learning_session", "get_session_context", "retrieve_session_history", "update_session_progress"])
        self.assertTrue(all(r["ok"] for r in results), results)
        self.assertEqual(results[-1]["data"]["count"], 1)

    def test_assessment_server(self):
        set_principal(Principal("stdio", "teacher"))
        spec = importlib.util.spec_from_file_location("as_server", HERE / "kupi-assessment-mcp" / "server.py")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        def calls(results):
            yield "create_practice_activity", {"student_id": "stu_200", "class_level": 6, "topic_id": "c6-math-factors"}
            aid = results[0]["data"]["assessment_id"]
            yield "evaluate_response", {"assessment_id": aid, "question_id": "q1", "answer": "1"}
            yield "submit_student_answer", {"assessment_id": aid, "question_id": "q1", "student_id": "stu_200", "answer": "12"}
            yield "get_assessment_feedback", {"assessment_id": aid, "student_id": "stu_200"}
            yield "get_assessment_questions", {"class_level": 7, "topic_id": "c7-sci-plants", "count": 3}

        tools, results = self._call(mod, calls)
        self.assertEqual(tools, ["create_practice_activity", "evaluate_response", "get_assessment_feedback", "get_assessment_questions", "submit_student_answer"])
        self.assertTrue(all(r["ok"] for r in results), results)
        self.assertEqual(results[3]["data"]["answered"], 1)


if __name__ == "__main__":
    unittest.main()
