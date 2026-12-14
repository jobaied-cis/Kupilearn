# AI-assisted development at Kupi

How AI tools are used to build Kupi, and the guard rails around them.

## Frontend AI / visual app builders
Lovable, Claude Artifacts, ChatGPT Canvas, Gemini Canvas and Cursor Composer/Agent
are used for UI prototyping, responsive layout exploration and component drafts.
Their output is never merged as-is: a developer ports it into the codebase's own
stack (Next.js App Router, Tailwind theme tokens in `src/app/globals.css`, the
`src/components` structure), removes anything that conflicts with Kupi's
accessibility and privacy rules, and adds tests. This repository contains the
final, reviewed code, not raw tool exports.

## Coding agents and context files
- `AGENTS.md` — conventions every coding agent must follow.
- `.cursor/rules/*.mdc` + `docs/PRD.md` — Cursor rules and the product requirements they reference.
- `memory-bank/` — Cline Memory Bank (brief, product, system patterns, tech, active context, progress).
- `.claude/skills/` — Claude Skills for recurring tasks (adding MCP tools, changing RAG safely).
- `aidlc-docs/` — AWS AI-DLC workflow artifacts with approval gates and an audit log.

## MCP servers used during development
Configured in `.mcp.json` (Claude Code) and `.cursor/mcp.json` (Cursor):
GitHub (repository/PR operations), Supabase (schema inspection, read-only SQL),
Filesystem (scoped to `data/`, `docs/`, `Book/`), Playwright (browser testing of
`/docs` and `/analytics`) and Google Drive (curriculum documents). Supabase runs
`--read-only`; Filesystem is limited to content folders; tokens come from env vars.

## Review gate
AI-generated code is accepted only after `npm test`, `npm run test:python`,
`npm run typecheck`, `npm run lint` and `npm run eval` pass and a human reviews the diff.
