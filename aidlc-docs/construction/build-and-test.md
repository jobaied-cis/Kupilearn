# Build & test

```bash
npm install && npm test            # Vitest: app, RAG, AI platform, MCP servers (in-memory MCP client)
python -m venv .venv && .venv/Scripts/pip install -r mcp-servers/requirements.txt pydantic langgraph
npm run test:python                # Python MCP servers (real MCP client), agents, data platform
npm run mcp:smoke                  # spawns all 5 MCP servers over stdio and runs a cross-server flow
npm run eval                       # RAG regression set: precision/recall/faithfulness + judge
npm run typecheck && npm run lint && npm run build
npm run test:e2e                   # Playwright against a running app
```
