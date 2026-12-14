import { z } from "zod";
import { ActivityRepository, publicExercise } from "../../../mcp-servers/kupi-interactive-learning-mcp/src/activities";
import { learningRecommendations, performanceSummary, ProgressRepository } from "../../../mcp-servers/kupi-student-progress-mcp/src/progress-model";
import { findTopic } from "../nctb/catalog";
import { advancedRetrieve } from "../rag/rag-pipeline";
import { hybridSearch } from "../rag/hybrid-search";

/**
 * Agent tool registry (controlled tool access).
 *
 * Each tool has a Zod input schema (validated before execution), a
 * description used for LLM tool calling, and an allow-list of agents that may
 * call it. The same capabilities are exposed to external hosts by the Kupi
 * MCP servers; in-process agents call them directly to avoid a network hop.
 */
export type AgentName = "planner" | "curriculum_agent" | "tutor_agent" | "assessment_agent" | "progress_agent";

export interface AgentTool<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  input: S;
  allowedAgents: AgentName[];
  run(args: z.infer<S>): unknown;
}

const progressRepo = new ProgressRepository();
const activityRepo = new ActivityRepository();

function tool<S extends z.ZodType>(t: AgentTool<S>): AgentTool<S> {
  return t;
}

export const AGENT_TOOLS = [
  tool({
    name: "search_curriculum_content",
    description: "Hybrid search over NCTB curriculum topics.",
    input: z.object({ query: z.string().min(2), classLevel: z.number().int().min(6).max(10).optional() }),
    allowedAgents: ["curriculum_agent", "planner"],
    run: ({ query, classLevel }) => hybridSearch(query, { classLevel, limit: 5 }).map((h) => ({ id: h.chunk.id, path: h.chunk.path, text: h.chunk.text })),
  }),
  tool({
    name: "retrieve_learning_material",
    description: "RAG-grounded learning material with sources for a question.",
    input: z.object({ query: z.string().min(2), classLevel: z.number().int().min(6).max(10).optional() }),
    allowedAgents: ["curriculum_agent", "tutor_agent"],
    run: ({ query, classLevel }) => advancedRetrieve(query, { classLevel }),
  }),
  tool({
    name: "create_interactive_exercise",
    description: "Create a practice exercise for a topic.",
    input: z.object({ classLevel: z.number().int().min(6).max(10), topicId: z.string(), type: z.enum(["number_puzzle", "term_match", "sequence_order"]) }),
    allowedAgents: ["assessment_agent"],
    run: ({ classLevel, topicId, type }) => publicExercise(activityRepo.create(classLevel, topicId, type)),
  }),
  tool({
    name: "retrieve_performance_summary",
    description: "Summarise a student's performance.",
    input: z.object({ studentId: z.string().min(3) }),
    allowedAgents: ["progress_agent"],
    run: ({ studentId }) => performanceSummary(progressRepo.get(studentId)),
  }),
  tool({
    name: "get_learning_recommendations",
    description: "What the student should study next.",
    input: z.object({ studentId: z.string().min(3) }),
    allowedAgents: ["progress_agent", "planner"],
    run: ({ studentId }) => learningRecommendations(progressRepo.get(studentId)),
  }),
  tool({
    name: "get_topic",
    description: "Look up a curriculum topic by id.",
    input: z.object({ classLevel: z.number().int(), topicId: z.string() }),
    allowedAgents: ["curriculum_agent", "assessment_agent", "tutor_agent"],
    run: ({ classLevel, topicId }) => findTopic(classLevel, topicId),
  }),
];

export class ToolAccessError extends Error {}

/** Executes a tool for an agent after allow-list and schema checks. */
export function invokeTool(agent: AgentName, name: string, args: unknown): unknown {
  const t = AGENT_TOOLS.find((x) => x.name === name) as AgentTool | undefined;
  if (!t) throw new ToolAccessError(`Unknown tool ${name}`);
  if (!t.allowedAgents.includes(agent)) throw new ToolAccessError(`${agent} may not call ${name}`);
  const parsed = t.input.safeParse(args);
  if (!parsed.success) throw new ToolAccessError(`Invalid arguments for ${name}: ${parsed.error.message}`);
  return t.run(parsed.data);
}

export function toolSignatures(agent: AgentName) {
  return AGENT_TOOLS.filter((t) => t.allowedAgents.includes(agent)).map((t) => ({
    name: t.name,
    description: t.description,
    parameters: z.toJSONSchema(t.input) as Record<string, unknown>,
  }));
}
