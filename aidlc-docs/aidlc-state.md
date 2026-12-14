# AI-DLC state — Kupi

Workflow: [AWS AI-DLC](https://github.com/awslabs/aidlc-workflows) (aws-samples) — Inception → Construction → Operations, with a human approval gate after every stage.

| Phase | Stage | Artifact | Gate |
|---|---|---|---|
| Inception | Workspace detection | brownfield Next.js 16 app, existing RAG + Meta LLM | ✅ approved |
| Inception | Requirements analysis | [inception/requirements.md](inception/requirements.md) | ✅ approved |
| Inception | User stories | [inception/user-stories.md](inception/user-stories.md) | ✅ approved |
| Inception | Application design | [inception/application-design.md](inception/application-design.md) | ✅ approved |
| Construction | Functional design — MCP servers | [construction/mcp-servers-functional-design.md](construction/mcp-servers-functional-design.md) | ✅ approved |
| Construction | Code generation | `src/lib/ai`, `src/lib/rag`, `mcp-servers/`, `ai-agents/`, `data-platform/` | ✅ approved |
| Construction | Build & test | [construction/build-and-test.md](construction/build-and-test.md) | ✅ tests green |
| Operations | Deploy & observe | `vercel.json`, `/api/system/status`, `/api/ai/usage` | ⏳ pending production keys |

Decisions and approvals are logged in [audit.md](audit.md).
