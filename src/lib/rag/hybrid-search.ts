import { Bm25Index } from "./bm25";
import { buildCurriculumChunks, type CurriculumChunk } from "./chunking";
import { contextualizeChunks, type ContextualizedChunk } from "./contextual-rag";
import { embedText, embeddingCosine } from "./embed";
import { graphRetrieve } from "./graph-rag";
import { buildKnowledgeGraph, type KnowledgeGraph } from "./knowledge-graph";

/**
 * Hybrid Search (Keyword + Vector + Graph) with Reciprocal Rank Fusion.
 *
 * Each retriever ranks contextualized chunks independently:
 *   - vector: cosine similarity of embeddings (semantic match)
 *   - keyword: BM25 over the contextual text (exact curriculum terms)
 *   - graph: Graph RAG traversal of the knowledge graph (related/prerequisite topics)
 * RRF merges the rankings: score = Σ weight / (k + rank). This is robust to
 * the very different score scales of the three retrievers.
 */
export interface HybridHit {
  chunk: ContextualizedChunk;
  score: number;
  signals: { vector?: number; keyword?: number; graph?: number };
}

export interface CurriculumIndex {
  chunks: ContextualizedChunk[];
  byId: Map<string, ContextualizedChunk>;
  vectors: Map<string, number[]>;
  bm25: Bm25Index;
  graph: KnowledgeGraph;
}

let cachedIndex: CurriculumIndex | null = null;

export function buildCurriculumIndex(chunks: CurriculumChunk[] = buildCurriculumChunks()): CurriculumIndex {
  const contextual = contextualizeChunks(chunks);
  return {
    chunks: contextual,
    byId: new Map(contextual.map((c) => [c.id, c])),
    vectors: new Map(contextual.map((c) => [c.id, embedText(c.contextualText)])),
    bm25: new Bm25Index(contextual.map((c) => ({ id: c.id, text: c.contextualText }))),
    graph: buildKnowledgeGraph(chunks),
  };
}

export function getCurriculumIndex(): CurriculumIndex {
  cachedIndex ??= buildCurriculumIndex();
  return cachedIndex;
}

export function reciprocalRankFusion(rankings: { ids: string[]; weight: number }[], k = 60): Map<string, number> {
  const fused = new Map<string, number>();
  for (const { ids, weight } of rankings) {
    ids.forEach((id, rank) => fused.set(id, (fused.get(id) ?? 0) + weight / (k + rank + 1)));
  }
  return fused;
}

export interface HybridSearchOptions {
  limit?: number;
  classLevel?: number;
  subjectId?: string;
  weights?: { vector: number; keyword: number; graph: number };
}

export function hybridSearch(query: string, opts: HybridSearchOptions = {}, index: CurriculumIndex = getCurriculumIndex()): HybridHit[] {
  const weights = opts.weights ?? { vector: 1, keyword: 1, graph: 0.7 };
  const allowed = (c: ContextualizedChunk) =>
    (opts.classLevel === undefined || c.classLevel === opts.classLevel) && (!opts.subjectId || c.subjectId === opts.subjectId);

  const q = embedText(query);
  const vector = index.chunks
    .filter(allowed)
    .map((c) => ({ id: c.id, score: embeddingCosine(q, index.vectors.get(c.id) ?? []) }))
    .filter((r) => r.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
  const keyword = index.bm25.search(query, 60).filter((r) => allowed(index.byId.get(r.id)!)).slice(0, 30);
  const graph = graphRetrieve(index.graph, query, { classLevel: opts.classLevel, limit: 30 }).filter((h) => {
    const c = index.byId.get(h.chunkId);
    return c ? allowed(c) : false;
  });

  const fused = reciprocalRankFusion([
    { ids: vector.map((r) => r.id), weight: weights.vector },
    { ids: keyword.map((r) => r.id), weight: weights.keyword },
    { ids: graph.map((h) => h.chunkId), weight: weights.graph },
  ]);
  const vMap = new Map(vector.map((r) => [r.id, r.score]));
  const kMap = new Map(keyword.map((r) => [r.id, r.score]));
  const gMap = new Map(graph.map((h) => [h.chunkId, h.score]));
  return [...fused.entries()]
    .map(([id, score]) => ({
      chunk: index.byId.get(id)!,
      score,
      signals: { vector: vMap.get(id), keyword: kMap.get(id), graph: gMap.get(id) },
    }))
    .filter((h) => h.chunk && (h.signals.keyword !== undefined || h.signals.graph !== undefined))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 8);
}
