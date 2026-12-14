import { conceptTerms } from "../ai/token-optimization/graphify-compressor";
import type { KnowledgeGraph } from "./knowledge-graph";

/**
 * Graph RAG — retrieval by traversing the curriculum knowledge graph.
 *
 * 1. Link the question to graph entities (concept and topic nodes whose
 *    labels match question terms).
 * 2. Expand 2 hops (topic ⇄ concept ⇄ related/preceding topics).
 * 3. Score each reachable topic by 1/(1+hops) × number of seed links, which
 *    surfaces prerequisite and related topics a pure vector search misses
 *    (e.g. "equation" questions also pull in "algebraic expressions").
 * 4. Return the chunk ids attached to the best topics plus the reasoning path.
 */
export interface GraphRagHit {
  chunkId: string;
  topicNode: string;
  score: number;
  hops: number;
}

export function linkEntities(kg: KnowledgeGraph, question: string): string[] {
  const terms = new Set(conceptTerms(question));
  const seeds: string[] = [];
  for (const node of kg.nodes.values()) {
    if (node.type !== "concept" && node.type !== "topic") continue;
    const labelTerms = conceptTerms(node.label);
    if (labelTerms.length && labelTerms.some((t) => terms.has(t))) seeds.push(node.id);
  }
  return seeds;
}

export function graphRetrieve(kg: KnowledgeGraph, question: string, opts: { hops?: number; limit?: number; classLevel?: number } = {}): GraphRagHit[] {
  const seeds = linkEntities(kg, question);
  if (seeds.length === 0) return [];
  const reach = kg.expand(seeds, opts.hops ?? 2);
  const hits = new Map<string, GraphRagHit>();
  for (const [nodeId, hops] of reach) {
    const node = kg.nodes.get(nodeId);
    if (!node || node.type !== "topic") continue;
    if (opts.classLevel !== undefined && !nodeId.startsWith(`topic:${opts.classLevel}:`)) continue;
    const seedLinks = kg.neighbours(nodeId).filter((e) => seeds.includes(e.to)).length + (seeds.includes(nodeId) ? 2 : 0);
    const score = (1 / (1 + hops)) * (1 + seedLinks);
    for (const chunkId of node.chunkIds) {
      const prev = hits.get(chunkId);
      if (!prev || prev.score < score) hits.set(chunkId, { chunkId, topicNode: nodeId, score, hops });
    }
  }
  return [...hits.values()].sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 8);
}
