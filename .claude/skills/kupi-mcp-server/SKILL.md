---
name: kupi-mcp-server
description: Add or change a tool on one of Kupi's MCP servers (curriculum, learning session, assessment, student progress, interactive learning). Use when the task mentions an MCP tool, mcp-servers/, or exposing a Kupi capability to Claude Desktop / Cursor.
---

# Adding a tool to a Kupi MCP server

1. Pick the server: TypeScript servers live in `mcp-servers/kupi-*-mcp/src/server.ts`; Python servers in `mcp-servers/kupi-*-mcp/server.py`.
2. TypeScript: call `registerSecureTool(server, ctx, { name, title, description, input: z.object({...}), requiredRole, readOnly }, handler)`.
   Python: decorate with `@mcp.tool()` then `@secure_tool(SERVER_NAME, "<role>")`, typed parameters with `Annotated[..., Field(...)]`.
3. Choose the minimum role: `student` for reads and own-session writes, `teacher` for writes about other learners.
4. Never return answer keys or student free text you did not need. Throw `ToolError(code, message)` for expected failures.
5. Add a test (TS: `mcp-servers/mcp-servers.test.ts` via `InMemoryTransport`; Python: `mcp-servers/test_python_mcp_servers.py` via `mcp.Client`).
6. Add the tool name to `MCP_SERVERS` in `src/lib/platform/system-status.ts`, then run `npm test`, `npm run test:python` and `npm run mcp:smoke`.
