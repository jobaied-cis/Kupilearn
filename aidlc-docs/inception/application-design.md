# Application design

```
Next.js app (src/app)
 ├─ /api/rag/ask ───────────► RAG pipeline (src/lib/rag/rag-pipeline.ts)
 │                              guardrails → hybrid retrieval (BM25+vector+graph, RRF, rerank)
 │                              → token optimization → multi-LLM router → output guardrails
 ├─ /api/agents/tutor ───────► orchestrator (planner → curriculum/tutor/assessment/progress agents)
 ├─ /api/mcp/[server] ───────► TS MCP servers over Streamable HTTP
 ├─ /api/data/*, /api/analytics/metrics, /api/cron/*, /api/webhooks/automation
 └─ /docs, /analytics, /dashboard (existing)

mcp-servers/            5 MCP servers (3 TypeScript, 2 Python), shared security contract
ai-agents/              framework integrations (Python)
data-platform/          acquisition → parsing → storage → insights → pipelines (Python)
automation/             n8n, Airflow, Zapier
supabase/               Postgres + pgvector schema
```

Provider abstraction: `LLMProvider.chat(ChatRequest)`; each adapter translates caching and structured-output hints into its own API. Engines keep the existing `LLMClient` interface; `GatewayLLMClient` adapts the router to it.
