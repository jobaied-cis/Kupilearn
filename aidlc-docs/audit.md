# AI-DLC audit log

Each entry records the stage, the decision, and why. Newest last.

- **Inception / requirements** — Scope: multi-LLM gateway, advanced RAG, five Kupi MCP servers, agent integrations, data platform, live `/docs`. Constraint carried over from the existing codebase: never invent textbook content; answer "not in the curriculum" instead.
- **Inception / design** — Keep Meta as the default provider (`LLM_PROVIDER=meta`); the gateway is opt-in (`LLM_PROVIDER=gateway`) so existing behaviour is unchanged.
- **Construction / MCP** — Two languages on purpose (TypeScript for curriculum/progress/interactive servers that share app code; Python for session/assessment servers backed by SQLite). Shared security contract in both.
- **Construction / RAG** — Evaluation found Bengali questions retrieved nothing (context recall 0.86). Added glossary-based cross-lingual query expansion; recall → 1.0 on the regression set.
- **Construction / RAG** — Evaluation found an off-curriculum question ("football world cup") matched "Living World" via BM25. Added a minimum query-coverage threshold in the reranker (and the Python agent tool).
- **Construction / MCP** — MCP Python SDK resolved to v2 (`MCPServer`, not `FastMCP`); servers written against v2.
