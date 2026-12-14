import { tokenizeForEmbedding } from "./embed";
import type { HybridHit } from "./hybrid-search";

/**
 * Second-stage reranker. After hybrid retrieval returns ~8–30 candidates,
 * each candidate is rescored on fine-grained relevance signals:
 *   - query-term coverage of the chunk (what fraction of the question it answers)
 *   - key-term exact matches (curriculum vocabulary)
 *   - learner-level match (same class level as the student)
 *   - fused retrieval score
 * Chunks covering too little of the question (`minCoverage`) are dropped,
 * so an off-curriculum question honestly retrieves nothing.
 * Keeping only the top few chunks after reranking is what lets the prompt
 * stay small (fewer tokens) while staying grounded.
 */
const QUESTION_WORDS = new Set("who,whom,whose,which,when,where,why,do,does,did,can,could,should,would,is,are,was,were,won,give,tell,me,my,about,explain,please,কী,কি,কীভাবে,কেন,কোন,করব,করে,করো,হয়,আমি,আমাকে,বলো,বুঝাও".split(","));

export interface RerankedHit extends HybridHit {
  /** Share of the question's content words found in the chunk (0..1). */
  coverage: number;
}

export function rerank(query: string, hits: HybridHit[], opts: { classLevel?: number; topK?: number; minCoverage?: number } = {}): RerankedHit[] {
  const qTokens = new Set(tokenizeForEmbedding(query).filter((t) => !QUESTION_WORDS.has(t)));
  const maxFused = Math.max(...hits.map((h) => h.score), 1e-9);
  return hits
    .map((h) => {
      const chunkTokens = new Set(tokenizeForEmbedding(`${h.chunk.topic} ${h.chunk.text}`));
      const coverage = qTokens.size ? [...qTokens].filter((t) => chunkTokens.has(t)).length / qTokens.size : 0;
      const keyTermHits = h.chunk.keyTerms.filter((k) => qTokens.has(k.toLowerCase())).length;
      const levelMatch = opts.classLevel !== undefined && h.chunk.classLevel === opts.classLevel ? 1 : 0;
      const score = 0.45 * coverage + 0.15 * Math.min(1, keyTermHits) + 0.1 * levelMatch + 0.3 * (h.score / maxFused);
      return { ...h, score, coverage };
    })
    .filter((h) => h.coverage >= (opts.minCoverage ?? 0))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.topK ?? 4);
}
