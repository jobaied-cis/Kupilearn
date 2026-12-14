# Kupi agents on agent frameworks

The in-app orchestrator (`src/lib/agents/orchestrator.ts`) runs Kupi's tutoring
workflow: planner → curriculum → tutor → assessment → progress agents. This
folder implements the same workflow on popular frameworks, all sharing
`kupi_agents/tools.py`:

| Module | Framework | What it shows |
|---|---|---|
| `langgraph_tutor.py` | LangGraph | `StateGraph` with conditional routing (classify → retrieve → explain/practice) — runs without an LLM key and is tested |
| `autogen_classroom.py` | AutoGen | `RoundRobinGroupChat` of a teacher agent (with tools) and a curious classmate agent |
| `openai_agents_tutor.py` | OpenAI Agents SDK | triage agent with `handoffs` to tutor and assessor, `@function_tool` tools |
| `swarm_handoffs.py` | OpenAI Swarm | lightweight handoff functions with `context_variables` |
| `pydantic_ai_assessor.py` | Pydantic-AI | typed `AnswerEvaluation` output + `tool_plain` tool |
| `google_adk_agent.py` | Google ADK | `root_agent` with Kupi tools, run via `Runner` + `InMemorySessionService` |
| `hermes_agent.py` | Hermes (Nous Research) | `<tool_call>` function-calling loop on a local Hermes model (Ollama) |
| `openclaw/skills/kupi-tutor/SKILL.md` | OpenClaw | skill that drives Kupi's MCP servers |

```bash
pip install -r ai-agents/requirements.txt     # install the frameworks you want
python -m unittest ai-agents/tests/test_agents.py
python ai-agents/kupi_agents/langgraph_tutor.py "Explain LCM and give me practice"
```

Framework modules other than LangGraph and Hermes need that framework's package
and a model key to run end to end.
