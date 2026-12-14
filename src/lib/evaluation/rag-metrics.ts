import { tokenizeForEmbedding } from "../rag/embed";

/**
 * RAGAS-style retrieval/generation metrics computed deterministically
 * (token-overlap approximations, no LLM needed, so they run in CI):
 *
 * - contextPrecision: share of retrieved chunks that are relevant
 *   (relevant = belongs to an expected chapter/topic id).
 * - contextRecall: share of expected chapters/topics that were retrieved.
 * - faithfulness: share of answer sentences whose content words are
 *   supported by the retrieved context (unsupported claims lower it).
 * - answerRelevancy: overlap between the question's content words and the answer.
 */
const words = (t: string) => new Set(tokenizeForEmbedding(t).filter((w) => w.length > 2));

export function contextPrecision(retrievedIds: string[], expectedIds: string[]): number {
  if (retrievedIds.length === 0) return expectedIds.length === 0 ? 1 : 0;
  const relevant = retrievedIds.filter((id) => expectedIds.some((e) => id.includes(e))).length;
  return relevant / retrievedIds.length;
}

export function contextRecall(retrievedIds: string[], expectedIds: string[]): number {
  if (expectedIds.length === 0) return 1;
  return expectedIds.filter((e) => retrievedIds.some((id) => id.includes(e))).length / expectedIds.length;
}

export function faithfulness(answer: string, context: string): number {
  const ctx = words(context);
  const sentences = answer.split(/(?<=[.!?।])\s+/).filter((s) => words(s).size > 0);
  if (sentences.length === 0) return 0;
  const supported = sentences.filter((s) => {
    const w = [...words(s)];
    return w.filter((x) => ctx.has(x)).length / w.length >= 0.5;
  }).length;
  return supported / sentences.length;
}

export function answerRelevancy(question: string, answer: string): number {
  const q = words(question);
  if (q.size === 0) return 0;
  const a = words(answer);
  return [...q].filter((w) => a.has(w)).length / q.size;
}
