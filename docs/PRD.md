# PRD — Kupi AI learning platform

**Product:** Kupi, an AI teacher for Bangladeshi students in Classes 6–10 following the NCTB national curriculum.
**Problem:** Students lack patient, curriculum-aligned help in their own language; generic chatbots hallucinate and ignore the syllabus.
**Goal:** Trustworthy, curriculum-grounded, bilingual AI tutoring with measurable quality and low cost per answer.

## Success metrics
- RAG regression set: context recall ≥ 0.85, faithfulness ≥ 0.5, judge overall ≥ 3/5 (`npm run eval`).
- 100% of answers either cite curriculum material or say it is missing.
- Prompt tokens reduced by the optimization pipeline on every RAG call (reported per answer).
- Works with no API keys (extractive mode) and offline with a local runtime.

## Scope (this release)
| Area | Deliverable |
|---|---|
| Tutoring | `/api/rag/ask`, `/api/agents/tutor`, `/docs` playground |
| Models | 8 cloud LLM families + Vercel AI Gateway + 8 local runtimes behind one router |
| Token optimization | dedup, Graphify, Caveman, prompt/context caching, structured outputs |
| MCP | 5 servers (curriculum, learning session, assessment, student progress, interactive learning) |
| Agents | in-app orchestrator + LangGraph, AutoGen, OpenAI Agents SDK, Swarm, Pydantic-AI, Google ADK, Hermes |
| Data | upload/ingest, analytics, `/analytics`, exports, n8n/Airflow/Zapier, cron |

## Out of scope
Parameter fine-tuning (we adapt with prompts, curriculum context and few-shot examples); storing identifiable learner data before legal review.

## Risks
Provider outages (mitigated by fallback routing), hallucination (grounding + citation checks), cost (caching + compression + local models), privacy (PII redaction, pseudonymous ids).
