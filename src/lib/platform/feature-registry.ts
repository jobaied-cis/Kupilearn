/**
 * Kupi feature registry — maps every capability listed in the "Kupi Feature"
 * submission to the source files that implement it. It powers the live /docs
 * page and mirrors FEATURES.md at the repository root.
 *
 * `status`:
 *   implemented — working code in this repository, covered by tests
 *   integrated  — configuration / integration code for an external tool or service
 *                 (works when that service or credential is available)
 *   process     — a development-process practice; the repo contains its artifacts
 */
export type FeatureStatus = "implemented" | "integrated" | "process";

export interface FeatureEntry {
  name: string;
  status: FeatureStatus;
  files: string[];
  note?: string;
}

export interface FeatureSection {
  id: string;
  title: string;
  entries: FeatureEntry[];
}

const f = (name: string, status: FeatureStatus, files: string[], note?: string): FeatureEntry => ({ name, status, files, note });

export const FEATURE_SECTIONS: FeatureSection[] = [
  {
    id: "token-optimization",
    title: "Token Optimization Tools & Methods",
    entries: [
      f("Graphify — graph-based prompt compression", "implemented", ["src/lib/ai/token-optimization/graphify-compressor.ts"]),
      f("Caveman — token-slimming prompt compressor", "implemented", ["src/lib/ai/token-optimization/caveman-compressor.ts"]),
      f("Anthropic Prompt Caching", "implemented", ["src/lib/ai/providers/claude.ts", "src/lib/ai/token-optimization/prompt-caching.ts"]),
      f("OpenAI Prompt Caching", "implemented", ["src/lib/ai/providers/openai-compatible.ts", "src/lib/ai/providers/openai-chatgpt.ts"]),
      f("Gemini Context Caching", "implemented", ["src/lib/ai/providers/gemini.ts"]),
      f("DeepSeek Context Caching", "implemented", ["src/lib/ai/providers/deepseek.ts", "src/lib/ai/providers/openai-compatible.ts"]),
      f("Semantic chunk dedup", "implemented", ["src/lib/ai/token-optimization/semantic-dedup.ts"]),
      f("Structured outputs / JSON mode", "implemented", ["src/lib/ai/token-optimization/structured-output.ts", "src/lib/ai/gateway-llm-client.ts"]),
      f("Token optimization pipeline", "implemented", ["src/lib/ai/token-optimization/index.ts", "src/lib/rag/rag-pipeline.ts"]),
    ],
  },
  {
    id: "llms",
    title: "LLMs / Models Used",
    entries: [
      f("Claude (Anthropic SDK)", "integrated", ["src/lib/ai/providers/claude.ts"]),
      f("ChatGPT (OpenAI)", "integrated", ["src/lib/ai/providers/openai-chatgpt.ts"]),
      f("Gemini (Google)", "integrated", ["src/lib/ai/providers/gemini.ts"]),
      f("Kimi (Moonshot AI)", "integrated", ["src/lib/ai/providers/kimi.ts"]),
      f("DeepSeek", "integrated", ["src/lib/ai/providers/deepseek.ts"]),
      f("Llama (Meta)", "integrated", ["src/lib/ai/providers/llama.ts", "src/lib/meta/meta-client.ts"]),
      f("Grok (xAI)", "integrated", ["src/lib/ai/providers/grok.ts"]),
      f("Qwen (Alibaba Cloud)", "integrated", ["src/lib/ai/providers/qwen.ts"]),
      f("Task-aware model router with fallback", "implemented", ["src/lib/ai/providers/model-router.ts", "src/lib/ai/providers/registry.ts"]),
    ],
  },
  {
    id: "rag",
    title: "Retrieval & RAG",
    entries: [
      f("Naive RAG (chunk + embed + retrieve)", "implemented", ["src/lib/rag/rag-pipeline.ts", "src/lib/rag/retrieve.ts", "src/lib/rag/embed.ts"]),
      f("Vector Database (pgvector / Supabase)", "implemented", ["src/lib/rag/vector-store.ts", "supabase/migrations/0001_kupi_core.sql", "scripts/rag/schema.sql"]),
      f("Contextual RAG (Anthropic-style)", "implemented", ["src/lib/rag/contextual-rag.ts"]),
      f("Variable / Semantic Chunking", "implemented", ["src/lib/rag/chunking.ts"]),
      f("Graph RAG", "implemented", ["src/lib/rag/graph-rag.ts"]),
      f("Knowledge Graph / Other Graph Methods", "implemented", ["src/lib/rag/knowledge-graph.ts", "src/lib/curriculum/graph/schema.cypher"]),
      f("Hybrid Search (Keyword + Vector)", "implemented", ["src/lib/rag/hybrid-search.ts", "src/lib/rag/bm25.ts"]),
      f("Reranking", "implemented", ["src/lib/rag/reranker.ts"]),
      f("Embedding providers (local, OpenAI, Gemini, Ollama, sentence-transformers)", "implemented", ["src/lib/rag/embedding-providers.ts", "scripts/rag/ingest.py"]),
      f("LangChain document pipeline", "integrated", ["scripts/rag/langchain_pipeline.py"]),
    ],
  },
  {
    id: "mcp-built",
    title: "MCP Servers we BUILT",
    entries: [
      f("kupi-curriculum-mcp (TypeScript)", "implemented", ["mcp-servers/kupi-curriculum-mcp/src/server.ts"], "list_subjects, get_chapters, get_topics, retrieve_learning_material, search_curriculum_content"),
      f("kupi-learning-session-mcp (Python)", "implemented", ["mcp-servers/kupi-learning-session-mcp/server.py"], "create_learning_session, get_session_context, update_session_progress, retrieve_session_history, end_learning_session"),
      f("kupi-assessment-mcp (Python)", "implemented", ["mcp-servers/kupi-assessment-mcp/server.py"], "get_assessment_questions, create_practice_activity, submit_student_answer, evaluate_response, get_assessment_feedback"),
      f("kupi-student-progress-mcp (TypeScript)", "implemented", ["mcp-servers/kupi-student-progress-mcp/src/server.ts"], "get_student_progress, update_learning_milestone, get_completed_activities, retrieve_performance_summary, get_learning_recommendations"),
      f("kupi-interactive-learning-mcp (TypeScript)", "implemented", ["mcp-servers/kupi-interactive-learning-mcp/src/server.ts"], "list_learning_activities, get_activity_details, create_interactive_exercise, submit_activity_response, get_activity_results"),
      f("Transports: stdio + Streamable HTTP", "implemented", ["mcp-servers/shared/transport.ts", "mcp-servers/python_shared/security.py", "src/app/api/mcp/[server]/route.ts"]),
      f("Auth, RBAC, validation, rate limiting, structured logging", "implemented", ["mcp-servers/shared/security.ts", "mcp-servers/shared/tool-kit.ts", "mcp-servers/python_shared/security.py"]),
    ],
  },
  {
    id: "mcp-used",
    title: "MCP Servers we USED & MCP clients",
    entries: [
      f("GitHub MCP Server", "integrated", [".mcp.json", ".cursor/mcp.json"]),
      f("Supabase MCP Server", "integrated", [".mcp.json", ".cursor/mcp.json"]),
      f("Filesystem MCP Server", "integrated", [".mcp.json", ".cursor/mcp.json"]),
      f("Playwright MCP Server", "integrated", [".mcp.json", ".cursor/mcp.json"]),
      f("Google Drive MCP Server", "integrated", [".mcp.json", ".cursor/mcp.json"]),
      f("Clients: Cursor, Claude Desktop, custom MCP-enabled agents", "implemented", [".cursor/mcp.json", "mcp-servers/claude_desktop_config.example.json", "src/lib/agents/mcp-client.ts", "scripts/mcp/smoke-test.ts"]),
    ],
  },
  {
    id: "agents",
    title: "Agent Frameworks & Orchestration",
    entries: [
      f("Custom planner/executor multi-agent orchestration", "implemented", ["src/lib/agents/orchestrator.ts", "src/lib/agents/tools.ts"]),
      f("Hermes (Nous Research) function calling", "implemented", ["src/lib/agents/hermes-function-calling.ts", "ai-agents/kupi_agents/hermes_agent.py"]),
      f("OpenClaw skill", "integrated", ["ai-agents/openclaw/skills/kupi-tutor/SKILL.md"]),
      f("LangGraph", "integrated", ["ai-agents/kupi_agents/langgraph_tutor.py"]),
      f("AutoGen (Microsoft)", "integrated", ["ai-agents/kupi_agents/autogen_classroom.py"]),
      f("OpenAI Swarm", "integrated", ["ai-agents/kupi_agents/swarm_handoffs.py"]),
      f("OpenAI Agents SDK", "integrated", ["ai-agents/kupi_agents/openai_agents_tutor.py"]),
      f("Pydantic-AI", "integrated", ["ai-agents/kupi_agents/pydantic_ai_assessor.py"]),
      f("Google ADK", "integrated", ["ai-agents/kupi_agents/google_adk_agent.py"]),
    ],
  },
  {
    id: "adaptation-eval",
    title: "Adaptation, Evaluation & Responsible AI",
    entries: [
      f("Prompt-level adaptation (curriculum instructions, few-shot)", "implemented", ["src/lib/adaptation/prompt-builder.ts", "src/lib/adaptation/few-shot-examples.ts"]),
      f("Bengali language understanding", "implemented", ["src/lib/adaptation/bengali-language.ts"]),
      f("LLM-as-judge (6-dimension rubric)", "implemented", ["src/lib/evaluation/llm-judge.ts"]),
      f("RAGAS-style metrics + regression set", "implemented", ["src/lib/evaluation/rag-metrics.ts", "src/lib/evaluation/regression-set.ts", "scripts/eval/run-evals.ts"]),
      f("Responsible AI guardrails (PII, injection, safety, disclosure)", "implemented", ["src/lib/responsible-ai/guardrails.ts"]),
      f("Observability: logging, usage, cost, lineage", "implemented", ["src/lib/observability/index.ts", "src/app/api/ai/usage/route.ts"]),
    ],
  },
  {
    id: "local-llm",
    title: "Local / On-device LLMs",
    entries: [
      f("Runtimes: Ollama, LM Studio, vLLM, llama.cpp, Apple MLX, GPT4All, TGI, TensorRT-LLM", "integrated", ["src/lib/ai/providers/local-runtimes.ts", "docker-compose.local-llm.yml"]),
      f("Models: Kimi, DeepSeek, GLM, Llama 3.x, Qwen 2.5, Gemma 2", "integrated", ["src/lib/ai/providers/local-models.ts", "scripts/local-llm/pull-models.sh", "scripts/local-llm/benchmark.ts"]),
    ],
  },
  {
    id: "automation",
    title: "Workflow Automation",
    entries: [
      f("n8n (self-hosted)", "integrated", ["automation/n8n/kupi-learning-session-workflow.json", "docker-compose.yml"]),
      f("Zapier", "integrated", ["automation/zapier/README.md", "src/app/api/webhooks/automation/route.ts"]),
      f("Apache Airflow", "integrated", ["automation/airflow/dags/kupi_curriculum_pipeline.py"]),
      f("LangGraph", "integrated", ["ai-agents/kupi_agents/langgraph_tutor.py"]),
      f("Vercel Cron schedule", "implemented", ["vercel.json", "src/app/api/cron/daily-digest/route.ts"]),
    ],
  },
  {
    id: "data",
    title: "Data Lifecycle & Engineering",
    entries: [
      f("Acquisition: scrapers, AI extraction, bulk upload, API pull, email, OCR, speech-to-text", "integrated", ["data-platform/kupi_data/acquisition"]),
      f("Parsing, cleaning, schema validation (JSON/CSV/XLSX/PDF/Markdown/HTML/images/audio/video)", "implemented", ["src/lib/data/ingestion.ts", "data-platform/kupi_data/parsing"]),
      f("Storage: Postgres, NoSQL, pgvector, DuckDB warehouse, Delta lakehouse, Neo4j, Redis", "integrated", ["src/lib/data/storage.ts", "data-platform/kupi_data/storage", "supabase/migrations/0001_kupi_core.sql"]),
      f("Visualization: Recharts, Chart.js, ECharts, Observable Plot, Metabase, Dash", "implemented", ["src/app/analytics/page.tsx", "src/components/analytics", "data-platform/kupi_data/visualization/dash_app.py", "docker-compose.yml"]),
      f("Insights: classical ML, deep learning, forecasting, clustering, rules, statistics, RAG", "implemented", ["src/lib/data/analytics.ts", "data-platform/kupi_data/insights"]),
      f("Pipelines, scheduling, streaming", "implemented", ["data-platform/kupi_data/pipelines", "src/app/api/cron/daily-digest/route.ts"]),
      f("Outbound APIs, webhooks & exports", "implemented", ["src/app/api/data/export/route.ts", "src/app/api/webhooks/automation/route.ts"]),
    ],
  },
  {
    id: "devx",
    title: "Tooling, AI-DLC & Tunneling",
    entries: [
      f("AWS AI-DLC workflow", "process", ["aidlc-docs/"]),
      f("Cursor Rules + PRD workflow", "process", [".cursor/rules/", "docs/PRD.md"]),
      f("Cline Memory Bank", "process", ["memory-bank/"]),
      f("Claude Skills", "process", [".claude/skills/"]),
      f("AGENTS.md spec", "process", ["AGENTS.md"]),
      f("Tunneling: ngrok, Cloudflare Tunnel, Tailscale Funnel, localtunnel, PageKite, Codespaces", "integrated", ["scripts/tunnel/expose.mjs", ".devcontainer/devcontainer.json"]),
      f("VS Code workspace", "process", [".vscode/"]),
      f("Playwright end-to-end tests", "implemented", ["e2e/", "playwright.config.ts"]),
      f("Remotion educational video", "integrated", ["video/"]),
      f("Frontend AI builders (Lovable, Cursor, Claude Artifacts, Gemini/ChatGPT Canvas)", "process", ["docs/ai-assisted-development.md"]),
    ],
  },
];

export function featureCounts() {
  const all = FEATURE_SECTIONS.flatMap((s) => s.entries);
  return {
    total: all.length,
    implemented: all.filter((e) => e.status === "implemented").length,
    integrated: all.filter((e) => e.status === "integrated").length,
    process: all.filter((e) => e.status === "process").length,
  };
}
