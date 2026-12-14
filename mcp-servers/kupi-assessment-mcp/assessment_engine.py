"""Assessment engine: question generation, answer evaluation and constructive feedback.

* Questions are generated per curriculum topic:
    - numeric items for math topics (LCM/HCF, fractions, equations, area)
    - multiple-choice "which term" items from the topic's key terms
    - a short open-response item graded against a keyword rubric
* Evaluation detects common misconceptions (e.g. adding fraction numerators AND
  denominators, sign errors in equations) and explains them kindly.
* Answer keys are stored server-side (SQLite) and never sent with questions.
"""
from __future__ import annotations

import json
import math
import os
import random
import sqlite3
import time
import uuid
from fractions import Fraction
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY, mode TEXT NOT NULL, student_id TEXT, class_level INTEGER NOT NULL,
  topic_id TEXT NOT NULL, questions TEXT NOT NULL, created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS answers (
  assessment_id TEXT NOT NULL, question_id TEXT NOT NULL, student_id TEXT NOT NULL,
  answer TEXT NOT NULL, correct INTEGER NOT NULL, score REAL NOT NULL, feedback TEXT NOT NULL,
  submitted_at REAL NOT NULL, PRIMARY KEY (assessment_id, question_id, student_id)
);
"""


def _math_item(topic_id: str, rng: random.Random, qid: str, difficulty: str) -> dict:
    hi = {"easy": 9, "medium": 15, "hard": 30}[difficulty]
    if "factors" in topic_id:
        a, b = rng.randint(3, hi), rng.randint(3, hi)
        lcm = a * b // math.gcd(a, b)
        return {"id": qid, "type": "numeric", "prompt": f"What is the LCM of {a} and {b}?", "answer": str(lcm),
                "explanation": f"HCF({a},{b}) = {math.gcd(a, b)}, so LCM = {a}×{b}÷{math.gcd(a, b)} = {lcm}.",
                "meta": {"a": a, "b": b, "kind": "lcm"}}
    if "fraction" in topic_id:
        d1, d2 = rng.randint(2, min(hi, 9)), rng.randint(2, min(hi, 9))
        n1, n2 = rng.randint(1, d1 - 1), rng.randint(1, d2 - 1)
        total = Fraction(n1, d1) + Fraction(n2, d2)
        return {"id": qid, "type": "numeric", "prompt": f"Add {n1}/{d1} + {n2}/{d2} (simplest form a/b).",
                "answer": f"{total.numerator}/{total.denominator}" if total.denominator != 1 else str(total.numerator),
                "explanation": f"Use the common denominator {d1 * d2 // math.gcd(d1, d2)}; the sum is {total}.",
                "meta": {"n1": n1, "d1": d1, "n2": n2, "d2": d2, "kind": "fraction_add"}}
    if "area" in topic_id:
        length, width = rng.randint(2, hi), rng.randint(2, hi)
        return {"id": qid, "type": "numeric", "prompt": f"Area of a rectangle {length} cm by {width} cm (cm²)?",
                "answer": str(length * width), "explanation": f"Area = {length} × {width} = {length * width} cm².",
                "meta": {"l": length, "w": width, "kind": "area"}}
    x, k = rng.randint(2, hi), rng.randint(1, hi)
    return {"id": qid, "type": "numeric", "prompt": f"Solve: x + {k} = {x + k}", "answer": str(x),
            "explanation": f"Subtract {k} from both sides: x = {x + k} − {k} = {x}.", "meta": {"x": x, "k": k, "kind": "equation"}}


def generate_questions(topic: dict, count: int, difficulty: str, seed: str) -> list[dict]:
    rng = random.Random(seed)
    items: list[dict] = []
    is_math = topic["id"].split("-")[1:2] == ["math"]
    terms = topic.get("keyTerms") or [topic["title"]]
    for i in range(count):
        qid = f"q{i + 1}"
        if is_math and i % 3 != 2:
            items.append(_math_item(topic["id"], rng, qid, difficulty))
        elif i % 3 == 2 or not terms:
            items.append({"id": qid, "type": "open", "prompt": f"In 2-3 sentences, explain: {topic['objective']}",
                          "answer": ", ".join(terms), "rubric_keywords": [t.lower() for t in terms],
                          "explanation": f"A strong answer mentions: {', '.join(terms)}."})
        else:
            correct = terms[i % len(terms)]
            options = sorted(set(terms) | {"none of these"})
            items.append({"id": qid, "type": "mcq", "prompt": f"Which key term belongs to '{topic['title']}'? ({correct[0]}…)",
                          "options": options, "answer": correct, "explanation": f"'{correct}' is a key term of {topic['title']}."})
    return items


def _norm(s: str) -> str:
    return s.strip().lower().replace(" ", "")


def detect_misconception(question: dict, answer: str) -> str | None:
    meta = question.get("meta", {})
    kind = meta.get("kind")
    a = _norm(answer)
    if kind == "fraction_add" and a == f"{meta['n1'] + meta['n2']}/{meta['d1'] + meta['d2']}":
        return "You added the numerators AND the denominators. Denominators must first be made the same; only numerators are added."
    if kind == "equation" and a == str(meta["x"] + 2 * meta["k"]):
        return "It looks like you added instead of subtracting. Undo +k by subtracting k from both sides."
    if kind == "lcm" and a == str(math.gcd(meta["a"], meta["b"])):
        return "That is the HCF (highest common factor). The LCM is the smallest number both divide into."
    if kind == "area" and a == str(2 * (meta["l"] + meta["w"])):
        return "That is the perimeter. Area multiplies length × width."
    return None


def evaluate(question: dict, answer: str) -> dict:
    qtype = question["type"]
    if qtype == "open":
        words = set(answer.lower().replace(",", " ").split())
        keys = question.get("rubric_keywords", [])
        hit = [k for k in keys if all(part in words for part in k.split())]
        score = round(min(1.0, len(hit) / max(1, min(2, len(keys)))), 2)
        correct = score >= 0.5
        feedback = ("Good explanation - you used the key ideas: " + ", ".join(hit)) if correct else (
            "Try to include the key ideas: " + ", ".join(keys[:3]))
        return {"correct": correct, "score": score, "feedback": feedback, "misconception": None}
    try:
        correct = Fraction(_norm(answer)) == Fraction(_norm(question["answer"])) if qtype == "numeric" else _norm(answer) == _norm(question["answer"])
    except (ValueError, ZeroDivisionError):
        correct = _norm(answer) == _norm(question["answer"])
    misconception = None if correct else detect_misconception(question, answer)
    feedback = "Correct! " + question["explanation"] if correct else (misconception or "Not quite. ") + " " + question["explanation"]
    return {"correct": correct, "score": 1.0 if correct else 0.0, "feedback": feedback.strip(), "misconception": misconception}


class AssessmentStore:
    def __init__(self, path: str | None = None):
        self.path = path or os.environ.get("KUPI_ASSESSMENT_DB") or str(Path(os.environ.get("KUPI_MCP_DATA_DIR", ".kupi-data")) / "assessments.sqlite3")
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    def create(self, mode: str, class_level: int, topic: dict, count: int, difficulty: str, student_id: str | None, seed: str | None = None) -> dict:
        aid = f"as_{uuid.uuid4().hex[:16]}"
        questions = generate_questions(topic, count, difficulty, seed or aid)
        self.db.execute("INSERT INTO assessments VALUES (?,?,?,?,?,?,?)",
                        (aid, mode, student_id, class_level, topic["id"], json.dumps(questions), time.time()))
        self.db.commit()
        return {"assessment_id": aid, "mode": mode, "topic": topic["title"], "questions": [public_question(q) for q in questions]}

    def questions(self, assessment_id: str) -> list[dict]:
        row = self.db.execute("SELECT questions FROM assessments WHERE id = ?", (assessment_id,)).fetchone()
        if row is None:
            raise KeyError(assessment_id)
        return json.loads(row["questions"])

    def question(self, assessment_id: str, question_id: str) -> dict:
        for q in self.questions(assessment_id):
            if q["id"] == question_id:
                return q
        raise KeyError(question_id)

    def submit(self, assessment_id: str, question_id: str, student_id: str, answer: str) -> dict:
        result = evaluate(self.question(assessment_id, question_id), answer)
        self.db.execute("INSERT OR REPLACE INTO answers VALUES (?,?,?,?,?,?,?,?)",
                        (assessment_id, question_id, student_id, answer[:500], int(result["correct"]), result["score"], result["feedback"], time.time()))
        self.db.commit()
        return result

    def feedback(self, assessment_id: str, student_id: str) -> dict:
        questions = {q["id"]: q for q in self.questions(assessment_id)}
        rows = self.db.execute("SELECT * FROM answers WHERE assessment_id = ? AND student_id = ? ORDER BY question_id",
                               (assessment_id, student_id)).fetchall()
        answered = [dict(r) for r in rows]
        score = sum(r["score"] for r in answered) / len(questions) if questions else 0
        misconceptions = [evaluate(questions[r["question_id"]], r["answer"])["misconception"] for r in answered if not r["correct"]]
        level = "excellent" if score >= 0.85 else "good" if score >= 0.6 else "developing"
        next_steps = {"excellent": "Great work! Try a harder practice set or move to the next topic.",
                      "good": "Nice progress. Review the explanations for the items you missed, then retry.",
                      "developing": "Let's revisit the core idea with your AI teacher, then try an easy practice set."}[level]
        return {"assessment_id": assessment_id, "answered": len(answered), "total": len(questions),
                "score": round(score, 3), "level": level,
                "per_question": [{"question_id": r["question_id"], "correct": bool(r["correct"]), "feedback": r["feedback"]} for r in answered],
                "misconceptions": [m for m in misconceptions if m], "next_steps": next_steps,
                "unanswered": [qid for qid in questions if qid not in {r["question_id"] for r in answered}]}


def public_question(q: dict) -> dict:
    return {k: v for k, v in q.items() if k not in ("answer", "explanation", "rubric_keywords", "meta")}
