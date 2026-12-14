import { describeProviders } from "../ai/providers/registry";
import { usageLedger } from "../observability";
import { getCurriculumIndex } from "../rag/hybrid-search";
import { featureCounts } from "./feature-registry";

/** Kupi MCP servers (static catalog of what each exposes). */
export const MCP_SERVERS = [
  { name: "kupi-curriculum-mcp", language: "TypeScript / MCP SDK", transports: ["stdio", "Streamable HTTP"], port: 3101, httpRoute: "/api/mcp/curriculum", tools: ["list_subjects", "get_chapters", "get_topics", "retrieve_learning_material", "search_curriculum_content"] },
  { name: "kupi-learning-session-mcp", language: "Python / MCP SDK", transports: ["stdio", "Streamable HTTP"], port: 3102, httpRoute: null, tools: ["create_learning_session", "get_session_context", "update_session_progress", "retrieve_session_history", "end_learning_session"] },
  { name: "kupi-assessment-mcp", language: "Python / MCP SDK", transports: ["stdio", "Streamable HTTP"], port: 3103, httpRoute: null, tools: ["get_assessment_questions", "create_practice_activity", "submit_student_answer", "evaluate_response", "get_assessment_feedback"] },
  { name: "kupi-student-progress-mcp", language: "TypeScript / MCP SDK", transports: ["stdio", "Streamable HTTP"], port: 3104, httpRoute: "/api/mcp/student-progress", tools: ["get_student_progress", "update_learning_milestone", "get_completed_activities", "retrieve_performance_summary", "get_learning_recommendations"] },
  { name: "kupi-interactive-learning-mcp", language: "TypeScript / MCP SDK", transports: ["stdio", "Streamable HTTP"], port: 3105, httpRoute: "/api/mcp/interactive-learning", tools: ["list_learning_activities", "get_activity_details", "create_interactive_exercise", "submit_activity_response", "get_activity_results"] },
] as const;

export function getSystemStatus() {
  const index = getCurriculumIndex();
  const providers = describeProviders(process.env);
  return {
    generatedAt: new Date().toISOString(),
    features: featureCounts(),
    llm: {
      providers: providers.length,
      configured: providers.filter((p) => p.configured).map((p) => p.id),
      defaultProvider: process.env.LLM_PROVIDER ?? "meta",
      usage: usageLedger.summary(),
    },
    rag: {
      chunks: index.chunks.length,
      knowledgeGraph: index.graph.stats(),
      retrievers: ["vector (cosine)", "keyword (BM25)", "graph (2-hop)", "RRF fusion", "rerank"],
    },
    mcpServers: MCP_SERVERS,
  };
}
