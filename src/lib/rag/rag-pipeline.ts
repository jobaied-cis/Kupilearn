import { detectLanguage, expandQuery } from "../adaptation/bengali-language";
import { fewShotMessages } from "../adaptation/few-shot-examples";
import { buildTutorSystemPrompt } from "../adaptation/prompt-builder";
import { routeChat, routeFor, type LearningTask } from "../ai/providers/model-router";
import type { Env, LLMProvider } from "../ai/providers/types";
import { optimizePrompt } from "../ai/token-optimization";
import { lineage, logEvent, newTraceId, usageLedger } from "../observability";
import { checkModelOutput, checkStudentInput } from "../responsible-ai/guardrails";
import { embedText, embeddingCosine } from "./embed";
import { getCurriculumIndex, hybridSearch, type HybridHit } from "./hybrid-search";
import { rerank } from "./reranker";

/**
 * Kupi RAG workflow — "Retrieval and Response Generation".
 *
 *   student question
 *     → Responsible-AI input guardrails (PII redaction, injection, sensitive topics)
 *     → retrieval: "naive" (embed + cosine top-k) or "advanced"
 *       (contextual chunks + hybrid BM25/vector/Graph-RAG with RRF + rerank)
 *     → token optimization (semantic dedup, Graphify, Caveman, cache layout)
 *     → curriculum-specific prompt + few-shot examples
 *     → task-aware multi-LLM router (Claude/GPT/Gemini/… or local runtime)
 *     → output guardrails + citation check
 *     → answer with sources, lineage record and usage metrics
 *
 * With no provider configured (or all failing), Kupi answers extractively
 * from the retrieved curriculum text — it never invents content, and says so
 * when the material is not in the curriculum.
 */
export type RetrievalMode = "naive" | "advanced";

export interface RagAskInput {
  question: string;
  classLevel?: number;
  subjectId?: string;
  mode?: RetrievalMode;
  task?: LearningTask;
}

export interface RagSource {
  id: string;
  path: string;
  text: string;
  source: string;
  score: number;
  signals?: HybridHit["signals"];
}

export interface RagAnswer {
  traceId: string;
  answer: string;
  grounded: boolean;
  language: string;
  mode: RetrievalMode;
  sources: RagSource[];
  generation: { provider: string; model: string; offline: boolean; attempts: { provider: string; ok: boolean; error?: string }[] };
  tokenOptimization: { tokensBefore: number; tokensAfter: number; removedDuplicates: number; topConcepts: string[]; prefixHash: string };
  guardrails: { inputFlags: string[]; outputIssues: string[]; disclosure: string };
}

export function naiveRetrieve(question: string, opts: { classLevel?: number; limit?: number } = {}): RagSource[] {
  const index = getCurriculumIndex();
  const q = embedText(expandQuery(question));
  return index.chunks
    .filter((c) => opts.classLevel === undefined || c.classLevel === opts.classLevel)
    .map((c) => ({ c, score: embeddingCosine(q, embedText(c.text)) }))
    .filter((r) => r.score > 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 4)
    .map(({ c, score }) => ({ id: c.id, path: c.path, text: c.text, source: c.source, score }));
}

export function advancedRetrieve(question: string, opts: { classLevel?: number; subjectId?: string } = {}): RagSource[] {
  const expanded = expandQuery(question); // cross-lingual (Bengali ⇄ English) query expansion
  const hits = rerank(expanded, hybridSearch(expanded, { ...opts, limit: 12 }), { classLevel: opts.classLevel, topK: 4, minCoverage: 0.34 });
  return hits.map((h) => ({ id: h.chunk.id, path: h.chunk.path, text: h.chunk.text, source: h.chunk.source, score: h.score, signals: h.signals }));
}

function extractiveAnswer(sources: RagSource[], language: string): string {
  if (sources.length === 0) {
    return language === "bn"
      ? "দুঃখিত, এই প্রশ্নের উত্তর কুপির পাঠ্যক্রম উপকরণে নেই। তোমার শিক্ষককে জিজ্ঞেস করো। (This is not in the curriculum material.)"
      : "Sorry — this is not in the curriculum material Kupi has. Please ask your teacher, or try rephrasing with your chapter name.";
  }
  const top = sources.slice(0, 2);
  return top.map((s) => `${s.text} [Source: ${s.path}]`).join("\n");
}

export async function askKupi(
  input: RagAskInput,
  deps: { env?: Env; fetch?: typeof fetch; providers?: LLMProvider[] } = {},
): Promise<RagAnswer> {
  const env = deps.env ?? (process.env as Env);
  const traceId = newTraceId();
  const mode = input.mode ?? "advanced";
  const inputCheck = checkStudentInput(input.question);
  const language = detectLanguage(input.question);

  const blocked = (answer: string): RagAnswer => ({
    traceId,
    answer,
    grounded: false,
    language,
    mode,
    sources: [],
    generation: { provider: "guardrail", model: "none", offline: true, attempts: [] },
    tokenOptimization: { tokensBefore: 0, tokensAfter: 0, removedDuplicates: 0, topConcepts: [], prefixHash: "" },
    guardrails: { inputFlags: inputCheck.flags, outputIssues: [], disclosure: "" },
  });
  if (!inputCheck.allowed) {
    logEvent("warn", "rag.input_blocked", { traceId, flags: inputCheck.flags });
    return blocked(inputCheck.safeResponse ?? "");
  }

  const question = inputCheck.sanitized;
  const sources =
    mode === "naive"
      ? naiveRetrieve(question, { classLevel: input.classLevel })
      : advancedRetrieve(question, { classLevel: input.classLevel, subjectId: input.subjectId });

  const systemRules = buildTutorSystemPrompt({ classLevel: input.classLevel ?? 6, language, mode: "explain" }, question);
  const optimized = optimizePrompt({
    systemRules,
    chunks: sources.map((s) => ({ id: s.path, text: s.text })),
    question,
    contextTokenBudget: 900,
  });

  let answer = extractiveAnswer(sources, language);
  let generation: RagAnswer["generation"] = { provider: "kupi-extractive", model: "none", offline: true, attempts: [] };
  const task = input.task ?? (language === "bn" ? "bengali_explanation" : "teacher_explanation");
  const providers = deps.providers ?? routeFor(task, env);

  if (sources.length > 0 && providers.length > 0) {
    const started = Date.now();
    try {
      const [system, ...rest] = optimized.messages;
      const res = await routeChat(
        task,
        { messages: [system!, ...fewShotMessages(language === "bn" ? "bengali_explanation" : "explain_concept", input.classLevel ?? 6), ...rest], maxTokens: 800, cache: optimized.cache },
        { env, fetch: deps.fetch ?? fetch },
        providers,
      );
      usageLedger.record({ provider: res.provider, model: res.model, task, ...res.usage, latencyMs: Date.now() - started, ok: true });
      answer = res.text;
      generation = { provider: res.provider, model: res.model, offline: false, attempts: res.attempts };
    } catch (error) {
      const attempts = (error as { attempts?: RagAnswer["generation"]["attempts"] }).attempts ?? [];
      generation = { ...generation, attempts };
      logEvent("warn", "rag.llm_fallback_extractive", { traceId, attempts: attempts.length });
    }
  }

  const outputCheck = checkModelOutput(answer, { requireCitation: !generation.offline });
  if (!outputCheck.ok) {
    answer = extractiveAnswer(sources, language);
    generation = { ...generation, provider: "kupi-extractive", offline: true };
  } else {
    answer = outputCheck.text;
  }

  lineage.add({
    traceId,
    at: new Date().toISOString(),
    question: { language, chars: question.length },
    retrieval: { mode, chunkIds: sources.map((s) => s.id), sources: [...new Set(sources.map((s) => s.source))] },
    generation: { provider: generation.provider, model: generation.model, promptPrefixHash: optimized.prefixHash, offline: generation.offline },
    guardrails: [...inputCheck.flags, ...outputCheck.issues],
  });
  logEvent("info", "rag.answered", { traceId, mode, sources: sources.length, provider: generation.provider });

  return {
    traceId,
    answer,
    grounded: sources.length > 0,
    language,
    mode,
    sources,
    generation,
    tokenOptimization: {
      tokensBefore: optimized.totalTokensBefore,
      tokensAfter: optimized.totalTokensAfter,
      removedDuplicates: optimized.removedDuplicates,
      topConcepts: optimized.topConcepts,
      prefixHash: optimized.prefixHash,
    },
    guardrails: { inputFlags: inputCheck.flags, outputIssues: outputCheck.issues, disclosure: outputCheck.disclosure },
  };
}
