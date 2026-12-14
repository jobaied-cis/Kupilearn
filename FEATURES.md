# Kupi — feature → code map

Every capability listed in the Kupi feature submission, mapped to the files that implement it.
Generated from `src/lib/platform/feature-registry.ts` (`npm run docs:features`); the same map is rendered live at `/docs`.

**80 features** — 42 implemented (working code with automated tests) · 31 integrated (code/configuration for an external tool or service, active when that service or its API key is available) · 7 development-process artifacts.

Verify: `npm test` · `npm run test:python` · `npm run mcp:smoke` · `npm run eval` · `npm run typecheck`.

## Token Optimization Tools & Methods

| Feature | Status | Implementation |
|---|---|---|
| Graphify — graph-based prompt compression | implemented | [`src/lib/ai/token-optimization/graphify-compressor.ts`](src/lib/ai/token-optimization/graphify-compressor.ts) |
| Caveman — token-slimming prompt compressor | implemented | [`src/lib/ai/token-optimization/caveman-compressor.ts`](src/lib/ai/token-optimization/caveman-compressor.ts) |
| Anthropic Prompt Caching | implemented | [`src/lib/ai/providers/claude.ts`](src/lib/ai/providers/claude.ts)<br>[`src/lib/ai/token-optimization/prompt-caching.ts`](src/lib/ai/token-optimization/prompt-caching.ts) |
| OpenAI Prompt Caching | implemented | [`src/lib/ai/providers/openai-compatible.ts`](src/lib/ai/providers/openai-compatible.ts)<br>[`src/lib/ai/providers/openai-chatgpt.ts`](src/lib/ai/providers/openai-chatgpt.ts) |
| Gemini Context Caching | implemented | [`src/lib/ai/providers/gemini.ts`](src/lib/ai/providers/gemini.ts) |
| DeepSeek Context Caching | implemented | [`src/lib/ai/providers/deepseek.ts`](src/lib/ai/providers/deepseek.ts)<br>[`src/lib/ai/providers/openai-compatible.ts`](src/lib/ai/providers/openai-compatible.ts) |
| Semantic chunk dedup | implemented | [`src/lib/ai/token-optimization/semantic-dedup.ts`](src/lib/ai/token-optimization/semantic-dedup.ts) |
| Structured outputs / JSON mode | implemented | [`src/lib/ai/token-optimization/structured-output.ts`](src/lib/ai/token-optimization/structured-output.ts)<br>[`src/lib/ai/gateway-llm-client.ts`](src/lib/ai/gateway-llm-client.ts) |
| Token optimization pipeline | implemented | [`src/lib/ai/token-optimization/index.ts`](src/lib/ai/token-optimization/index.ts)<br>[`src/lib/rag/rag-pipeline.ts`](src/lib/rag/rag-pipeline.ts) |

## LLMs / Models Used

| Feature | Status | Implementation |
|---|---|---|
| Claude (Anthropic SDK) | integrated | [`src/lib/ai/providers/claude.ts`](src/lib/ai/providers/claude.ts) |
| ChatGPT (OpenAI) | integrated | [`src/lib/ai/providers/openai-chatgpt.ts`](src/lib/ai/providers/openai-chatgpt.ts) |
| Gemini (Google) | integrated | [`src/lib/ai/providers/gemini.ts`](src/lib/ai/providers/gemini.ts) |
| Kimi (Moonshot AI) | integrated | [`src/lib/ai/providers/kimi.ts`](src/lib/ai/providers/kimi.ts) |
| DeepSeek | integrated | [`src/lib/ai/providers/deepseek.ts`](src/lib/ai/providers/deepseek.ts) |
| Llama (Meta) | integrated | [`src/lib/ai/providers/llama.ts`](src/lib/ai/providers/llama.ts)<br>[`src/lib/meta/meta-client.ts`](src/lib/meta/meta-client.ts) |
| Grok (xAI) | integrated | [`src/lib/ai/providers/grok.ts`](src/lib/ai/providers/grok.ts) |
| Qwen (Alibaba Cloud) | integrated | [`src/lib/ai/providers/qwen.ts`](src/lib/ai/providers/qwen.ts) |
| Task-aware model router with fallback | implemented | [`src/lib/ai/providers/model-router.ts`](src/lib/ai/providers/model-router.ts)<br>[`src/lib/ai/providers/registry.ts`](src/lib/ai/providers/registry.ts) |

## Retrieval & RAG

| Feature | Status | Implementation |
|---|---|---|
| Naive RAG (chunk + embed + retrieve) | implemented | [`src/lib/rag/rag-pipeline.ts`](src/lib/rag/rag-pipeline.ts)<br>[`src/lib/rag/retrieve.ts`](src/lib/rag/retrieve.ts)<br>[`src/lib/rag/embed.ts`](src/lib/rag/embed.ts) |
| Vector Database (pgvector / Supabase) | implemented | [`src/lib/rag/vector-store.ts`](src/lib/rag/vector-store.ts)<br>[`supabase/migrations/0001_kupi_core.sql`](supabase/migrations/0001_kupi_core.sql)<br>[`scripts/rag/schema.sql`](scripts/rag/schema.sql) |
| Contextual RAG (Anthropic-style) | implemented | [`src/lib/rag/contextual-rag.ts`](src/lib/rag/contextual-rag.ts) |
| Variable / Semantic Chunking | implemented | [`src/lib/rag/chunking.ts`](src/lib/rag/chunking.ts) |
| Graph RAG | implemented | [`src/lib/rag/graph-rag.ts`](src/lib/rag/graph-rag.ts) |
| Knowledge Graph / Other Graph Methods | implemented | [`src/lib/rag/knowledge-graph.ts`](src/lib/rag/knowledge-graph.ts)<br>[`src/lib/curriculum/graph/schema.cypher`](src/lib/curriculum/graph/schema.cypher) |
| Hybrid Search (Keyword + Vector) | implemented | [`src/lib/rag/hybrid-search.ts`](src/lib/rag/hybrid-search.ts)<br>[`src/lib/rag/bm25.ts`](src/lib/rag/bm25.ts) |
| Reranking | implemented | [`src/lib/rag/reranker.ts`](src/lib/rag/reranker.ts) |
| Embedding providers (local, OpenAI, Gemini, Ollama, sentence-transformers) | implemented | [`src/lib/rag/embedding-providers.ts`](src/lib/rag/embedding-providers.ts)<br>[`scripts/rag/ingest.py`](scripts/rag/ingest.py) |
| LangChain document pipeline | integrated | [`scripts/rag/langchain_pipeline.py`](scripts/rag/langchain_pipeline.py) |

## MCP Servers we BUILT

| Feature | Status | Implementation |
|---|---|---|
| kupi-curriculum-mcp (TypeScript)<br><sub>list_subjects, get_chapters, get_topics, retrieve_learning_material, search_curriculum_content</sub> | implemented | [`mcp-servers/kupi-curriculum-mcp/src/server.ts`](mcp-servers/kupi-curriculum-mcp/src/server.ts) |
| kupi-learning-session-mcp (Python)<br><sub>create_learning_session, get_session_context, update_session_progress, retrieve_session_history, end_learning_session</sub> | implemented | [`mcp-servers/kupi-learning-session-mcp/server.py`](mcp-servers/kupi-learning-session-mcp/server.py) |
| kupi-assessment-mcp (Python)<br><sub>get_assessment_questions, create_practice_activity, submit_student_answer, evaluate_response, get_assessment_feedback</sub> | implemented | [`mcp-servers/kupi-assessment-mcp/server.py`](mcp-servers/kupi-assessment-mcp/server.py) |
| kupi-student-progress-mcp (TypeScript)<br><sub>get_student_progress, update_learning_milestone, get_completed_activities, retrieve_performance_summary, get_learning_recommendations</sub> | implemented | [`mcp-servers/kupi-student-progress-mcp/src/server.ts`](mcp-servers/kupi-student-progress-mcp/src/server.ts) |
| kupi-interactive-learning-mcp (TypeScript)<br><sub>list_learning_activities, get_activity_details, create_interactive_exercise, submit_activity_response, get_activity_results</sub> | implemented | [`mcp-servers/kupi-interactive-learning-mcp/src/server.ts`](mcp-servers/kupi-interactive-learning-mcp/src/server.ts) |
| Transports: stdio + Streamable HTTP | implemented | [`mcp-servers/shared/transport.ts`](mcp-servers/shared/transport.ts)<br>[`mcp-servers/python_shared/security.py`](mcp-servers/python_shared/security.py)<br>[`src/app/api/mcp/[server]/route.ts`](src/app/api/mcp/[server]/route.ts) |
| Auth, RBAC, validation, rate limiting, structured logging | implemented | [`mcp-servers/shared/security.ts`](mcp-servers/shared/security.ts)<br>[`mcp-servers/shared/tool-kit.ts`](mcp-servers/shared/tool-kit.ts)<br>[`mcp-servers/python_shared/security.py`](mcp-servers/python_shared/security.py) |

## MCP Servers we USED & MCP clients

| Feature | Status | Implementation |
|---|---|---|
| GitHub MCP Server | integrated | [`.mcp.json`](.mcp.json)<br>[`.cursor/mcp.json`](.cursor/mcp.json) |
| Supabase MCP Server | integrated | [`.mcp.json`](.mcp.json)<br>[`.cursor/mcp.json`](.cursor/mcp.json) |
| Filesystem MCP Server | integrated | [`.mcp.json`](.mcp.json)<br>[`.cursor/mcp.json`](.cursor/mcp.json) |
| Playwright MCP Server | integrated | [`.mcp.json`](.mcp.json)<br>[`.cursor/mcp.json`](.cursor/mcp.json) |
| Google Drive MCP Server | integrated | [`.mcp.json`](.mcp.json)<br>[`.cursor/mcp.json`](.cursor/mcp.json) |
| Clients: Cursor, Claude Desktop, custom MCP-enabled agents | implemented | [`.cursor/mcp.json`](.cursor/mcp.json)<br>[`mcp-servers/claude_desktop_config.example.json`](mcp-servers/claude_desktop_config.example.json)<br>[`src/lib/agents/mcp-client.ts`](src/lib/agents/mcp-client.ts)<br>[`scripts/mcp/smoke-test.ts`](scripts/mcp/smoke-test.ts) |

## Agent Frameworks & Orchestration

| Feature | Status | Implementation |
|---|---|---|
| Custom planner/executor multi-agent orchestration | implemented | [`src/lib/agents/orchestrator.ts`](src/lib/agents/orchestrator.ts)<br>[`src/lib/agents/tools.ts`](src/lib/agents/tools.ts) |
| Hermes (Nous Research) function calling | implemented | [`src/lib/agents/hermes-function-calling.ts`](src/lib/agents/hermes-function-calling.ts)<br>[`ai-agents/kupi_agents/hermes_agent.py`](ai-agents/kupi_agents/hermes_agent.py) |
| OpenClaw skill | integrated | [`ai-agents/openclaw/skills/kupi-tutor/SKILL.md`](ai-agents/openclaw/skills/kupi-tutor/SKILL.md) |
| LangGraph | integrated | [`ai-agents/kupi_agents/langgraph_tutor.py`](ai-agents/kupi_agents/langgraph_tutor.py) |
| AutoGen (Microsoft) | integrated | [`ai-agents/kupi_agents/autogen_classroom.py`](ai-agents/kupi_agents/autogen_classroom.py) |
| OpenAI Swarm | integrated | [`ai-agents/kupi_agents/swarm_handoffs.py`](ai-agents/kupi_agents/swarm_handoffs.py) |
| OpenAI Agents SDK | integrated | [`ai-agents/kupi_agents/openai_agents_tutor.py`](ai-agents/kupi_agents/openai_agents_tutor.py) |
| Pydantic-AI | integrated | [`ai-agents/kupi_agents/pydantic_ai_assessor.py`](ai-agents/kupi_agents/pydantic_ai_assessor.py) |
| Google ADK | integrated | [`ai-agents/kupi_agents/google_adk_agent.py`](ai-agents/kupi_agents/google_adk_agent.py) |

## Adaptation, Evaluation & Responsible AI

| Feature | Status | Implementation |
|---|---|---|
| Prompt-level adaptation (curriculum instructions, few-shot) | implemented | [`src/lib/adaptation/prompt-builder.ts`](src/lib/adaptation/prompt-builder.ts)<br>[`src/lib/adaptation/few-shot-examples.ts`](src/lib/adaptation/few-shot-examples.ts) |
| Bengali language understanding | implemented | [`src/lib/adaptation/bengali-language.ts`](src/lib/adaptation/bengali-language.ts) |
| LLM-as-judge (6-dimension rubric) | implemented | [`src/lib/evaluation/llm-judge.ts`](src/lib/evaluation/llm-judge.ts) |
| RAGAS-style metrics + regression set | implemented | [`src/lib/evaluation/rag-metrics.ts`](src/lib/evaluation/rag-metrics.ts)<br>[`src/lib/evaluation/regression-set.ts`](src/lib/evaluation/regression-set.ts)<br>[`scripts/eval/run-evals.ts`](scripts/eval/run-evals.ts) |
| Responsible AI guardrails (PII, injection, safety, disclosure) | implemented | [`src/lib/responsible-ai/guardrails.ts`](src/lib/responsible-ai/guardrails.ts) |
| Observability: logging, usage, cost, lineage | implemented | [`src/lib/observability/index.ts`](src/lib/observability/index.ts)<br>[`src/app/api/ai/usage/route.ts`](src/app/api/ai/usage/route.ts) |

## Local / On-device LLMs

| Feature | Status | Implementation |
|---|---|---|
| Runtimes: Ollama, LM Studio, vLLM, llama.cpp, Apple MLX, GPT4All, TGI, TensorRT-LLM | integrated | [`src/lib/ai/providers/local-runtimes.ts`](src/lib/ai/providers/local-runtimes.ts)<br>[`docker-compose.local-llm.yml`](docker-compose.local-llm.yml) |
| Models: Kimi, DeepSeek, GLM, Llama 3.x, Qwen 2.5, Gemma 2 | integrated | [`src/lib/ai/providers/local-models.ts`](src/lib/ai/providers/local-models.ts)<br>[`scripts/local-llm/pull-models.sh`](scripts/local-llm/pull-models.sh)<br>[`scripts/local-llm/benchmark.ts`](scripts/local-llm/benchmark.ts) |

## Workflow Automation

| Feature | Status | Implementation |
|---|---|---|
| n8n (self-hosted) | integrated | [`automation/n8n/kupi-learning-session-workflow.json`](automation/n8n/kupi-learning-session-workflow.json)<br>[`docker-compose.yml`](docker-compose.yml) |
| Zapier | integrated | [`automation/zapier/README.md`](automation/zapier/README.md)<br>[`src/app/api/webhooks/automation/route.ts`](src/app/api/webhooks/automation/route.ts) |
| Apache Airflow | integrated | [`automation/airflow/dags/kupi_curriculum_pipeline.py`](automation/airflow/dags/kupi_curriculum_pipeline.py) |
| LangGraph | integrated | [`ai-agents/kupi_agents/langgraph_tutor.py`](ai-agents/kupi_agents/langgraph_tutor.py) |
| Vercel Cron schedule | implemented | [`vercel.json`](vercel.json)<br>[`src/app/api/cron/daily-digest/route.ts`](src/app/api/cron/daily-digest/route.ts) |

## Data Lifecycle & Engineering

| Feature | Status | Implementation |
|---|---|---|
| Acquisition: scrapers, AI extraction, bulk upload, API pull, email, OCR, speech-to-text | integrated | [`data-platform/kupi_data/acquisition`](data-platform/kupi_data/acquisition) |
| Parsing, cleaning, schema validation (JSON/CSV/XLSX/PDF/Markdown/HTML/images/audio/video) | implemented | [`src/lib/data/ingestion.ts`](src/lib/data/ingestion.ts)<br>[`data-platform/kupi_data/parsing`](data-platform/kupi_data/parsing) |
| Storage: Postgres, NoSQL, pgvector, DuckDB warehouse, Delta lakehouse, Neo4j, Redis | integrated | [`src/lib/data/storage.ts`](src/lib/data/storage.ts)<br>[`data-platform/kupi_data/storage`](data-platform/kupi_data/storage)<br>[`supabase/migrations/0001_kupi_core.sql`](supabase/migrations/0001_kupi_core.sql) |
| Visualization: Recharts, Chart.js, ECharts, Observable Plot, Metabase, Dash | implemented | [`src/app/analytics/page.tsx`](src/app/analytics/page.tsx)<br>[`src/components/analytics`](src/components/analytics)<br>[`data-platform/kupi_data/visualization/dash_app.py`](data-platform/kupi_data/visualization/dash_app.py)<br>[`docker-compose.yml`](docker-compose.yml) |
| Insights: classical ML, deep learning, forecasting, clustering, rules, statistics, RAG | implemented | [`src/lib/data/analytics.ts`](src/lib/data/analytics.ts)<br>[`data-platform/kupi_data/insights`](data-platform/kupi_data/insights) |
| Pipelines, scheduling, streaming | implemented | [`data-platform/kupi_data/pipelines`](data-platform/kupi_data/pipelines)<br>[`src/app/api/cron/daily-digest/route.ts`](src/app/api/cron/daily-digest/route.ts) |
| Outbound APIs, webhooks & exports | implemented | [`src/app/api/data/export/route.ts`](src/app/api/data/export/route.ts)<br>[`src/app/api/webhooks/automation/route.ts`](src/app/api/webhooks/automation/route.ts) |

## Tooling, AI-DLC & Tunneling

| Feature | Status | Implementation |
|---|---|---|
| AWS AI-DLC workflow | process | [`aidlc-docs/`](aidlc-docs/) |
| Cursor Rules + PRD workflow | process | [`.cursor/rules/`](.cursor/rules/)<br>[`docs/PRD.md`](docs/PRD.md) |
| Cline Memory Bank | process | [`memory-bank/`](memory-bank/) |
| Claude Skills | process | [`.claude/skills/`](.claude/skills/) |
| AGENTS.md spec | process | [`AGENTS.md`](AGENTS.md) |
| Tunneling: ngrok, Cloudflare Tunnel, Tailscale Funnel, localtunnel, PageKite, Codespaces | integrated | [`scripts/tunnel/expose.mjs`](scripts/tunnel/expose.mjs)<br>[`.devcontainer/devcontainer.json`](.devcontainer/devcontainer.json) |
| VS Code workspace | process | [`.vscode/`](.vscode/) |
| Playwright end-to-end tests | implemented | [`e2e/`](e2e/)<br>[`playwright.config.ts`](playwright.config.ts) |
| Remotion educational video | integrated | [`video/`](video/) |
| Frontend AI builders (Lovable, Cursor, Claude Artifacts, Gemini/ChatGPT Canvas) | process | [`docs/ai-assisted-development.md`](docs/ai-assisted-development.md) |
