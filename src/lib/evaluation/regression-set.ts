import { askKupi } from "../rag/rag-pipeline";
import type { Env, LLMProvider } from "../ai/providers/types";
import { judgeAnswer, RUBRIC_DIMENSIONS, type RubricDimension } from "./llm-judge";
import { answerRelevancy, contextPrecision, contextRecall, faithfulness } from "./rag-metrics";

/**
 * Regression evaluation set: fixed curriculum questions (English + Bengali)
 * with the chapter/topic ids that must be retrieved. `runRegressionSuite`
 * runs the full RAG pipeline on each case and reports retrieval metrics,
 * generation metrics and judge scores; CI fails if quality drops below the
 * thresholds (src/lib/rag/advanced-rag.test.ts, scripts/eval/run-evals.ts).
 */
export interface RegressionCase {
  id: string;
  question: string;
  classLevel: number;
  expectedIds: string[];
  referenceAnswer?: string;
}

export const REGRESSION_SET: RegressionCase[] = [
  { id: "lcm-hcf", question: "How do I find the LCM and HCF of two numbers?", classLevel: 6, expectedIds: ["math-factors"], referenceAnswer: "List factors and multiples; LCM is the least common multiple and HCF the highest common factor." },
  { id: "fractions", question: "How do I add fractions with unlike denominators?", classLevel: 6, expectedIds: ["math-fractions"] },
  { id: "equations", question: "How do I solve a simple equation by balancing both sides?", classLevel: 6, expectedIds: ["math-equations"] },
  { id: "photosynthesis", question: "How do plants make food by photosynthesis?", classLevel: 7, expectedIds: ["sci-plants"] },
  { id: "area", question: "What is the area and perimeter of a rectangle?", classLevel: 6, expectedIds: ["math-area"] },
  { id: "bn-fraction", question: "ভগ্নাংশ যোগ কীভাবে করব?", classLevel: 6, expectedIds: ["math-fractions"] },
  { id: "ratio-chapter", question: "What will students learn about ratio and percentages?", classLevel: 6, expectedIds: ["c6m-ch2"] },
];

export interface CaseReport {
  id: string;
  contextPrecision: number;
  contextRecall: number;
  faithfulness: number;
  answerRelevancy: number;
  judge: string;
  judgeOverall: number;
  scores: Record<RubricDimension, number>;
}

export async function runRegressionSuite(deps: { env?: Env; fetch?: typeof fetch; providers?: LLMProvider[] } = {}) {
  const reports: CaseReport[] = [];
  for (const c of REGRESSION_SET) {
    const res = await askKupi({ question: c.question, classLevel: c.classLevel, mode: "advanced" }, deps);
    const ids = res.sources.map((s) => s.id);
    const context = res.sources.map((s) => s.text).join("\n");
    const judged = await judgeAnswer({ question: c.question, answer: res.answer, context, classLevel: c.classLevel, referenceAnswer: c.referenceAnswer }, deps);
    const scores = Object.fromEntries(RUBRIC_DIMENSIONS.map((d) => [d, judged.verdict[d]])) as Record<RubricDimension, number>;
    reports.push({
      id: c.id,
      contextPrecision: contextPrecision(ids, c.expectedIds),
      contextRecall: contextRecall(ids, c.expectedIds),
      faithfulness: faithfulness(res.answer, context),
      answerRelevancy: answerRelevancy(c.question, res.answer),
      judge: judged.judge,
      judgeOverall: judged.overall,
      scores,
    });
  }
  const mean = (k: keyof Pick<CaseReport, "contextPrecision" | "contextRecall" | "faithfulness" | "answerRelevancy" | "judgeOverall">) =>
    reports.reduce((s, r) => s + r[k], 0) / Math.max(1, reports.length);
  return {
    cases: reports,
    summary: {
      contextPrecision: mean("contextPrecision"),
      contextRecall: mean("contextRecall"),
      faithfulness: mean("faithfulness"),
      answerRelevancy: mean("answerRelevancy"),
      judgeOverall: mean("judgeOverall"),
    },
  };
}
