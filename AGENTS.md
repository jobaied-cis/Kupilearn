<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Kupi project conventions (for AI coding agents)

- Product and scope: `docs/PRD.md`. AI-DLC stage artifacts: `aidlc-docs/`. Long-lived context: `memory-bank/`. Editor rules: `.cursor/rules/`. Claude Skills: `.claude/skills/`.
- Feature → code map: `FEATURES.md` (mirrors `src/lib/platform/feature-registry.ts`, rendered live at `/docs`).
- LLM calls go through `src/lib/ai/providers` (router + adapters). RAG lives in `src/lib/rag`; keep `npm run eval` above thresholds.
- MCP servers: `mcp-servers/` (TypeScript + Python). Register tools only with `registerSecureTool` / `@secure_tool`; stdout is reserved for MCP frames.
- Never invent curriculum content; return a "not in the curriculum" state. Student ids are pseudonymous; never store names, phones or addresses.
- Verify with `npm test`, `npm run test:python`, `npm run typecheck`, `npm run lint` before finishing.
