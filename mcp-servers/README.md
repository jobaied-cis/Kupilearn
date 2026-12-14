# Kupi MCP servers

Five Model Context Protocol servers expose Kupi's educational services to any
MCP client (Claude Desktop, Claude Code, Cursor, Kupi's own agents).

| Server | Language / SDK | Tools | stdio | Streamable HTTP |
|---|---|---|---|---|
| `kupi-curriculum-mcp` | TypeScript / `@modelcontextprotocol/sdk` | `list_subjects`, `get_chapters`, `get_topics`, `retrieve_learning_material`, `search_curriculum_content` | `npm run mcp:curriculum` | `:3101/mcp`, `/api/mcp/curriculum` |
| `kupi-learning-session-mcp` | Python / `mcp` (MCPServer) | `create_learning_session`, `get_session_context`, `update_session_progress`, `retrieve_session_history`, `end_learning_session` | `npm run mcp:session` | `:3102/mcp` |
| `kupi-assessment-mcp` | Python / `mcp` (MCPServer) | `get_assessment_questions`, `create_practice_activity`, `submit_student_answer`, `evaluate_response`, `get_assessment_feedback` | `npm run mcp:assessment` | `:3103/mcp` |
| `kupi-student-progress-mcp` | TypeScript / `@modelcontextprotocol/sdk` | `get_student_progress`, `update_learning_milestone`, `get_completed_activities`, `retrieve_performance_summary`, `get_learning_recommendations` | `npm run mcp:progress` | `:3104/mcp`, `/api/mcp/student-progress` |
| `kupi-interactive-learning-mcp` | TypeScript / `@modelcontextprotocol/sdk` | `list_learning_activities`, `get_activity_details`, `create_interactive_exercise`, `submit_activity_response`, `get_activity_results` | `npm run mcp:interactive` | `:3105/mcp`, `/api/mcp/interactive-learning` |

HTTP mode: add `-- --transport=http` (TS) or `--transport=http` (Python).

## Architecture
- `shared/` (TS) and `python_shared/` (Python) implement one contract: Bearer-token
  authentication (`KUPI_MCP_TOKENS`, constant-time compare), role-based access control
  (student < teacher < admin, per tool), token-bucket rate limiting, schema validation
  (Zod / Pydantic), a consistent `{ ok, data | error }` response and JSON logs on stderr.
- Curriculum data is shared with the app (`src/lib/nctb`) and exported for Python by
  `npm run export:curriculum` → `data/curriculum/nctb-catalog.json`.
- Persistence: SQLite (sessions, assessments) and atomic JSON stores (progress,
  activities) under `KUPI_MCP_DATA_DIR`.

## Clients
- Claude Code: `.mcp.json` · Cursor: `.cursor/mcp.json` · Claude Desktop: `claude_desktop_config.example.json`
- Custom agents: `src/lib/agents/mcp-client.ts` (`McpClientHub`, stdio or HTTP) — see `npm run mcp:smoke`.

Those configs also register the third-party servers we use while developing Kupi:
GitHub, Supabase, Filesystem, Playwright and Google Drive.

## Tests
`npm test` (TS servers through an in-memory MCP client) and
`npm run test:python` (Python servers through `mcp.Client`).
