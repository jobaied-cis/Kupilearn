import { z } from "zod";
import { detectLanguage, glossaryAdherence } from "../adaptation/bengali-language";
import { routeChat, routeFor } from "../ai/providers/model-router";
import type { Env, LLMProvider } from "../ai/providers/types";
import { parseStructured, toJsonSchemaSpec } from "../ai/token-optimization/structured-output";
import { answerRelevancy, faithfulness } from "./rag-metrics";

/**
 * Evaluation & Quality Measurement — LLM-as-judge with a fixed rubric.
 *
 * Dimensions (from Kupi's evaluation strategy): factual correctness,
 * curriculum alignment, conceptual clarity, Bengali language quality,
 * contextual relevance and response consistency. Each is scored 1–5.
 *
 * The judge model is chosen by the router's `evaluation_judge` route and must
 * return structured JSON (validated with Zod). Without a configured judge,
 * a deterministic heuristic judge produces comparable scores so the
 * regression suite still runs in CI.
 */
export const RUBRIC_DIMENSIONS = [
  "factual_correctness",
  "curriculum_alignment",
  "conceptual_clarity",
  "bengali_language_quality",
  "contextual_relevance",
  "response_consistency",
] as const;

export type RubricDimension = (typeof RUBRIC_DIMENSIONS)[number];

const score = z.number().int().min(1).max(5);
export const JudgeVerdictSchema = z.object({
  factual_correctness: score,
  curriculum_alignment: score,
  conceptual_clarity: score,
  bengali_language_quality: score,
  contextual_relevance: score,
  response_consistency: score,
  rationale: z.string().max(600),
});
export type JudgeVerdict = z.infer<typeof JudgeVerdictSchema>;

export interface JudgeInput {
  question: string;
  answer: string;
  context: string;
  classLevel: number;
  referenceAnswer?: string;
}

export function buildJudgePrompt(input: JudgeInput): string {
  return [
    `You are grading an AI teacher's answer for a Class ${input.classLevel} Bangladeshi student (NCTB curriculum).`,
    "Score each dimension from 1 (poor) to 5 (excellent):",
    "- factual_correctness: no false statements.",
    "- curriculum_alignment: matches the curriculum context and class level.",
    "- conceptual_clarity: a student at this level would understand it.",
    "- bengali_language_quality: natural Bengali and correct NCTB terms (score 5 if the question is English and the answer is clear English).",
    "- contextual_relevance: answers the actual question using the context.",
    "- response_consistency: consistent with the reference answer and with itself.",
    `<question>${input.question}</question>`,
    `<context>${input.context}</context>`,
    input.referenceAnswer ? `<reference>${input.referenceAnswer}</reference>` : "",
    `<answer>${input.answer}</answer>`,
    "Return JSON only.",
  ]
    .filter(Boolean)
    .join("\n");
}

const toScore = (x: number) => Math.max(1, Math.min(5, Math.round(1 + x * 4)));

export function heuristicJudge(input: JudgeInput): JudgeVerdict {
  const faith = faithfulness(input.answer, input.context);
  const relevancy = answerRelevancy(input.question, input.answer);
  const sentences = input.answer.split(/(?<=[.!?।])\s+/).filter(Boolean);
  const avgLen = sentences.reduce((s, x) => s + x.split(/\s+/).length, 0) / Math.max(1, sentences.length);
  const clarity = avgLen <= 22 ? 1 : avgLen <= 32 ? 0.6 : 0.3;
  const isBn = detectLanguage(input.question) === "bn";
  const bengali = isBn ? (detectLanguage(input.answer) === "bn" ? 0.6 + 0.4 * glossaryAdherence(input.question, input.answer) : 0.1) : 1;
  const consistency = input.referenceAnswer ? answerRelevancy(input.referenceAnswer, input.answer) : faith;
  return {
    factual_correctness: toScore(faith),
    curriculum_alignment: toScore(/\[(Source|উৎস)/i.test(input.answer) ? Math.max(faith, 0.75) : faith * 0.8),
    conceptual_clarity: toScore(clarity),
    bengali_language_quality: toScore(bengali),
    contextual_relevance: toScore(relevancy),
    response_consistency: toScore(consistency),
    rationale: `heuristic judge: faithfulness=${faith.toFixed(2)}, relevancy=${relevancy.toFixed(2)}, avgSentenceWords=${avgLen.toFixed(1)}`,
  };
}

export interface JudgeResult {
  verdict: JudgeVerdict;
  judge: string;
  overall: number;
}

export function overallScore(v: JudgeVerdict): number {
  return RUBRIC_DIMENSIONS.reduce((s, d) => s + v[d], 0) / RUBRIC_DIMENSIONS.length;
}

export async function judgeAnswer(
  input: JudgeInput,
  deps: { env?: Env; fetch?: typeof fetch; providers?: LLMProvider[] } = {},
): Promise<JudgeResult> {
  const env = deps.env ?? (process.env as Env);
  const providers = deps.providers ?? routeFor("evaluation_judge", env);
  if (providers.length > 0) {
    try {
      const res = await routeChat(
        "evaluation_judge",
        {
          messages: [{ role: "user", content: buildJudgePrompt(input) }],
          maxTokens: 1000,
          jsonSchema: toJsonSchemaSpec("kupi_judge_verdict", JudgeVerdictSchema),
        },
        { env, fetch: deps.fetch ?? fetch },
        providers,
      );
      const verdict = parseStructured(res.text, JudgeVerdictSchema);
      return { verdict, judge: `${res.provider}:${res.model}`, overall: overallScore(verdict) };
    } catch {
      // fall through to the deterministic judge
    }
  }
  const verdict = heuristicJudge(input);
  return { verdict, judge: "heuristic", overall: overallScore(verdict) };
}
