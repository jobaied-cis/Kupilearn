"""Hermes (Nous Research) function-calling agent on a local model.

Hermes 2/3 models take tool signatures inside <tools></tools> in the system
prompt and answer with <tool_call>{...}</tool_call>. This loop runs a Hermes
model on Ollama (OpenAI-compatible endpoint), executes the requested Kupi
tools, returns <tool_response> blocks, and repeats until a final answer.
Same protocol as src/lib/agents/hermes-function-calling.ts.

    ollama pull hermes3:8b
    python ai-agents/kupi_agents/hermes_agent.py "Give me practice on LCM"
"""
from __future__ import annotations

import inspect
import json
import os
import re
import sys
import urllib.request

try:
    from kupi_agents.tools import TOOL_FUNCTIONS
except ImportError:
    sys.path.insert(0, __file__.rsplit("kupi_agents", 1)[0])
    from kupi_agents.tools import TOOL_FUNCTIONS

TOOL_CALL_RE = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
PY_TO_JSON = {int: "integer", str: "string", float: "number", bool: "boolean"}


def tool_signature(fn) -> dict:
    params = inspect.signature(fn).parameters
    props = {name: {"type": PY_TO_JSON.get(p.annotation if not isinstance(p.annotation, str) else {"int": int, "str": str, "float": float}.get(p.annotation, str), "string")} for name, p in params.items()}
    required = [n for n, p in params.items() if p.default is inspect.Parameter.empty]
    return {"type": "function", "function": {"name": fn.__name__, "description": (fn.__doc__ or "").strip(), "parameters": {"type": "object", "properties": props, "required": required}}}


def system_prompt(tools) -> str:
    sigs = "\n".join(json.dumps(tool_signature(t)) for t in tools)
    return (
        "You are Kupi, a teacher for Bangladeshi students. You are a function calling AI model. "
        "You are provided with function signatures within <tools></tools> XML tags.\n"
        f"<tools>\n{sigs}\n</tools>\n"
        "For each function call return a json object with function name and arguments within <tool_call></tool_call> XML tags."
    )


def parse_tool_calls(text: str) -> list[dict]:
    calls = []
    for raw in TOOL_CALL_RE.findall(text):
        try:
            obj = json.loads(raw)
            if isinstance(obj.get("name"), str):
                calls.append({"name": obj["name"], "arguments": obj.get("arguments") or {}})
        except json.JSONDecodeError:
            continue
    return calls


def _chat(messages: list[dict]) -> str:
    base = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    body = json.dumps({"model": os.environ.get("KUPI_HERMES_MODEL", "hermes3:8b"), "messages": messages}).encode()
    req = urllib.request.Request(f"{base}/v1/chat/completions", data=body, headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as res:  # noqa: S310 - local runtime
        return json.loads(res.read())["choices"][0]["message"]["content"]


def run(question: str, chat=_chat, max_turns: int = 4) -> str:
    tools = {t.__name__: t for t in TOOL_FUNCTIONS}
    messages = [{"role": "system", "content": system_prompt(TOOL_FUNCTIONS)}, {"role": "user", "content": question}]
    for _ in range(max_turns):
        reply = chat(messages)
        calls = parse_tool_calls(reply)
        messages.append({"role": "assistant", "content": reply})
        if not calls:
            return reply
        for call in calls:
            fn = tools.get(call["name"])
            result = fn(**call["arguments"]) if fn else {"error": f"unknown tool {call['name']}"}
            messages.append({"role": "tool", "content": f"<tool_response>\n{json.dumps({'name': call['name'], 'content': result}, ensure_ascii=False)}\n</tool_response>"})
    return messages[-1]["content"]


if __name__ == "__main__":
    print(run(" ".join(sys.argv[1:]) or "Give me practice on LCM"))
