import { embedText, embeddingCosine } from "../../rag/embed";

/**
 * Semantic chunk dedup — removes retrieved chunks that say (almost) the same
 * thing before they are packed into the prompt. Exact duplicates are removed
 * by normalized-text hash; near duplicates by embedding cosine similarity
 * above `threshold`. The higher-ranked chunk always wins, so retrieval order
 * is preserved.
 */
export interface DedupItem {
  id: string;
  text: string;
}

export interface DedupResult<T extends DedupItem> {
  kept: T[];
  removed: { id: string; duplicateOf: string; similarity: number }[];
}

const normalize = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

export function semanticDedup<T extends DedupItem>(items: T[], threshold = 0.92): DedupResult<T> {
  const kept: T[] = [];
  const keptVectors: number[][] = [];
  const seen = new Map<string, string>();
  const removed: DedupResult<T>["removed"] = [];
  for (const item of items) {
    const key = normalize(item.text);
    const exact = seen.get(key);
    if (exact) {
      removed.push({ id: item.id, duplicateOf: exact, similarity: 1 });
      continue;
    }
    const vec = embedText(item.text);
    let dupIndex = -1;
    let best = 0;
    keptVectors.forEach((v, i) => {
      const sim = embeddingCosine(vec, v);
      if (sim > best) {
        best = sim;
        dupIndex = i;
      }
    });
    if (dupIndex >= 0 && best >= threshold) {
      removed.push({ id: item.id, duplicateOf: kept[dupIndex]!.id, similarity: Number(best.toFixed(4)) });
      continue;
    }
    seen.set(key, item.id);
    kept.push(item);
    keptVectors.push(vec);
  }
  return { kept, removed };
}
