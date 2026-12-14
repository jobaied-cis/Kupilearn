import { estimateTokens } from "./token-counter";

/**
 * Graphify — graph-based prompt compression.
 *
 * Retrieved curriculum context is often longer than the token budget. Instead
 * of truncating, Graphify:
 *   1. splits the context into sentences,
 *   2. builds a concept graph whose nodes are content terms and whose edges
 *      connect terms that co-occur in a sentence,
 *   3. ranks terms with PageRank (central concepts of the chapter score high)
 *      and boosts terms that appear in the student's question,
 *   4. scores each sentence by the centrality of the concepts it contains,
 *   5. keeps the highest-scoring sentences that fit the budget, in their
 *      original order so explanations still read naturally.
 *
 * The same idea powers the repository knowledge graph produced by the
 * `graphify` tool (graphify-out/) that AI coding agents query instead of
 * reading whole files.
 */
const STOP = new Set(
  "a,an,the,and,or,but,of,to,in,on,at,for,by,with,is,are,was,were,be,been,it,this,that,these,those,as,from,we,you,they,can,will,its,into,than,then,so,if,not,no,do,does,also,each,which,who,what,how,when,there"
    .split(","),
);

export function conceptTerms(sentence: string): string[] {
  return [
    ...new Set(
      sentence
        .toLowerCase()
        .split(/[^a-z0-9ঀ-৿]+/)
        .filter((t) => t.length > 2 && !STOP.has(t)),
    ),
  ];
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export type ConceptGraph = Map<string, Map<string, number>>;

export function buildConceptGraph(sentences: string[]): ConceptGraph {
  const graph: ConceptGraph = new Map();
  for (const sentence of sentences) {
    const terms = conceptTerms(sentence);
    for (const t of terms) if (!graph.has(t)) graph.set(t, new Map());
    for (let i = 0; i < terms.length; i += 1) {
      for (let j = i + 1; j < terms.length; j += 1) {
        const a = terms[i] as string;
        const b = terms[j] as string;
        graph.get(a)!.set(b, (graph.get(a)!.get(b) ?? 0) + 1);
        graph.get(b)!.set(a, (graph.get(b)!.get(a) ?? 0) + 1);
      }
    }
  }
  return graph;
}

/** Weighted PageRank over the concept graph. */
export function pageRank(graph: ConceptGraph, iterations = 30, damping = 0.85): Map<string, number> {
  const nodes = [...graph.keys()];
  const n = nodes.length || 1;
  let rank = new Map(nodes.map((k) => [k, 1 / n]));
  const outWeight = new Map(nodes.map((k) => [k, [...graph.get(k)!.values()].reduce((s, w) => s + w, 0)]));
  for (let it = 0; it < iterations; it += 1) {
    const next = new Map(nodes.map((k) => [k, (1 - damping) / n]));
    for (const node of nodes) {
      const total = outWeight.get(node) ?? 0;
      if (total === 0) continue;
      for (const [nb, w] of graph.get(node)!) {
        next.set(nb, (next.get(nb) ?? 0) + (damping * (rank.get(node) ?? 0) * w) / total);
      }
    }
    rank = next;
  }
  return rank;
}

export interface GraphifyResult {
  text: string;
  keptSentences: number;
  totalSentences: number;
  topConcepts: string[];
}

export function graphifyCompress(context: string, opts: { maxTokens: number; query?: string }): GraphifyResult {
  const sentences = splitSentences(context);
  if (estimateTokens(context) <= opts.maxTokens) {
    return { text: context, keptSentences: sentences.length, totalSentences: sentences.length, topConcepts: [] };
  }
  const rank = pageRank(buildConceptGraph(sentences));
  const queryTerms = new Set(conceptTerms(opts.query ?? ""));
  const scored = sentences.map((s, index) => {
    const terms = conceptTerms(s);
    const centrality = terms.reduce((sum, t) => sum + (rank.get(t) ?? 0) * (queryTerms.has(t) ? 3 : 1), 0);
    return { s, index, score: terms.length ? centrality / Math.sqrt(terms.length) : 0 };
  });
  const chosen = new Set<number>();
  let used = 0;
  for (const item of [...scored].sort((a, b) => b.score - a.score)) {
    const cost = estimateTokens(item.s);
    if (used + cost > opts.maxTokens) continue;
    chosen.add(item.index);
    used += cost;
  }
  const topConcepts = [...rank.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
  return {
    text: scored.filter((x) => chosen.has(x.index)).map((x) => x.s).join(" "),
    keptSentences: chosen.size,
    totalSentences: sentences.length,
    topConcepts,
  };
}
