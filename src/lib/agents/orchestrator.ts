import type { Env, LLMProvider } from "../ai/providers/types";
import { findTopic } from "../nctb/catalog";
import { hybridSearch } from "../rag/hybrid-search";
import { askKupi, type RagAnswer } from "../rag/rag-pipeline";
import { logEvent, newTraceId } from "../observability";
import { invokeTool, type AgentName } from "./tools";

/**
 * Kupi Agent Orchestrator — "Agent Frameworks & Orchestration".
 *
 * A planner/executor multi-agent design, deliberately simple and auditable:
 *
 *   Planner          classifies the student's intent and produces a plan:
 *                    an ordered list of steps, each owned by one specialist.
 *   Curriculum agent finds the exact topic(s) in the curriculum (hybrid + graph search).
 *   Tutor agent      generates the grounded explanation (RAG pipeline + LLM router).
 *   Assessment agent creates a practice exercise for the identified topic.
 *   Progress agent   reads performance + recommendations for personalisation.
 *
 * Every step runs through the controlled tool registry (allow-list + Zod
 * validation), and the full trace (plan, steps, tool calls, timings) is
 * returned so teachers and evaluators can see exactly what happened.
 * The Python agents (ai-agents/kupi_agents) implement the same workflow on
 * LangGraph, AutoGen, OpenAI Agents SDK, Swarm, Pydantic-AI and Google ADK.
 */
export type Intent = "explain" | "practice" | "progress" | "explain_and_practice";

export interface TutorRequest {
  message: string;
  classLevel: number;
  studentId?: string;
}

export interface PlanStep {
  agent: AgentName;
  action: string;
}

export interface StepTrace extends PlanStep {
  ok: boolean;
  ms: number;
  output?: unknown;
  error?: string;
}

export interface OrchestrationResult {
  traceId: string;
  intent: Intent;
  plan: PlanStep[];
  steps: StepTrace[];
  answer?: RagAnswer;
  topic?: { id: string; path: string };
  exercise?: unknown;
  progress?: unknown;
}

export function classifyIntent(message: string): Intent {
  const m = message.toLowerCase();
  const practice = /\b(practice|quiz|exercise|test me|questions?)\b|অনুশীলন|প্রশ্ন/.test(m);
  const progress = /\b(progress|how am i doing|my score|what next|recommend)\b|অগ্রগতি/.test(m);
  const explain = /\b(explain|what is|how|why|teach|understand)\b|কী|কেন|কীভাবে|বুঝ/.test(m);
  if (progress && !practice) return "progress";
  if (practice && explain) return "explain_and_practice";
  if (practice) return "practice";
  return "explain";
}

export function planFor(intent: Intent, hasStudent: boolean): PlanStep[] {
  const steps: PlanStep[] = [{ agent: "curriculum_agent", action: "locate_topic" }];
  if (intent === "explain" || intent === "explain_and_practice") steps.push({ agent: "tutor_agent", action: "explain_with_rag" });
  if (intent === "practice" || intent === "explain_and_practice") steps.push({ agent: "assessment_agent", action: "create_practice" });
  if (hasStudent && (intent === "progress" || intent === "practice")) steps.push({ agent: "progress_agent", action: "personalise" });
  return steps;
}

export async function runTutorWorkflow(
  req: TutorRequest,
  deps: { env?: Env; fetch?: typeof fetch; providers?: LLMProvider[] } = {},
): Promise<OrchestrationResult> {
  const traceId = newTraceId();
  const intent = classifyIntent(req.message);
  const plan = planFor(intent, Boolean(req.studentId));
  const result: OrchestrationResult = { traceId, intent, plan, steps: [] };

  for (const step of plan) {
    const started = Date.now();
    try {
      let output: unknown;
      switch (step.action) {
        case "locate_topic": {
          // Prefer a hit that is a real catalog topic (textbook objective chunks are not practisable topics).
          const hits = hybridSearch(req.message, { classLevel: req.classLevel, limit: 8 });
          const hit = hits.find((h) => findTopic(req.classLevel, h.chunk.topicId)) ?? hits[0];
          if (hit) result.topic = { id: hit.chunk.topicId, path: hit.chunk.path };
          output = result.topic ?? null;
          break;
        }
        case "explain_with_rag":
          result.answer = await askKupi({ question: req.message, classLevel: req.classLevel, mode: "advanced" }, deps);
          output = { provider: result.answer.generation.provider, sources: result.answer.sources.length };
          break;
        case "create_practice": {
          if (!result.topic) throw new Error("No curriculum topic found for practice");
          const type = result.topic.id.includes("-math-") ? "number_puzzle" : "term_match";
          result.exercise = invokeTool("assessment_agent", "create_interactive_exercise", { classLevel: req.classLevel, topicId: result.topic.id, type });
          output = { exerciseType: type };
          break;
        }
        case "personalise":
          result.progress = {
            summary: invokeTool("progress_agent", "retrieve_performance_summary", { studentId: req.studentId }),
            recommendations: invokeTool("progress_agent", "get_learning_recommendations", { studentId: req.studentId }),
          };
          output = "ok";
          break;
      }
      result.steps.push({ ...step, ok: true, ms: Date.now() - started, output });
    } catch (error) {
      result.steps.push({ ...step, ok: false, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) });
    }
  }
  logEvent("info", "agents.workflow_completed", { traceId, intent, steps: result.steps.length, failed: result.steps.filter((s) => !s.ok).length });
  return result;
}
