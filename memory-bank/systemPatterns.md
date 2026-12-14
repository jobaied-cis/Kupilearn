# System patterns
- **Provider adapter pattern:** `LLMProvider` + per-vendor adapters; router walks a per-task preference list with fallback.
- **RAG:** contextual chunks → BM25 + vector + Graph RAG → RRF → rerank (coverage threshold) → token optimization → LLM → guardrails.
- **MCP:** one factory per server; `registerSecureTool` / `@secure_tool` give RBAC + rate limit + logs + `{ok,data|error}`.
- **Honest fallbacks:** no key → extractive answer / heuristic judge / local embeddings; never fake a model call.
- **Medallion data:** bronze (raw) → silver (validated) → gold (aggregates).
