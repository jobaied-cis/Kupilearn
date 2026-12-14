# Requirements — Kupi AI platform

## Functional
1. **Grounded tutoring.** Answer Class 6–10 NCTB questions in Bengali or English using retrieved curriculum material, with citations; say when material is missing.
2. **Multiple LLMs.** Route each task to a suitable model (Claude, GPT, Gemini, DeepSeek, Kimi, Grok, Qwen, Llama) with fallback; support local runtimes for offline schools.
3. **Token efficiency.** Dedup, compress (Graphify, Caveman), cache prompt prefixes (Anthropic/OpenAI/Gemini/DeepSeek), structured outputs.
4. **MCP services.** Curriculum, learning session, assessment, student progress and interactive learning exposed as MCP servers over stdio and Streamable HTTP.
5. **Agents.** Planner/executor orchestration in-app; the same workflow on LangGraph, AutoGen, OpenAI Agents SDK, Swarm, Pydantic-AI, Google ADK, Hermes.
6. **Data lifecycle.** Upload/ingest, clean, validate, store, analyse (stats, forecasting, clustering, ML), visualise, export, automate.
7. **Live /docs.** Pitch + whitepaper + live system dashboard for evaluators.

## Non-functional
- Student privacy: pseudonymous ids only, PII redaction, no secrets client-side.
- Security: Bearer auth + RBAC + rate limiting on MCP; HMAC on webhooks; CRON_SECRET on cron.
- Works with zero API keys (extractive answers, heuristic judge, local embeddings).
- Every capability covered by automated tests.
