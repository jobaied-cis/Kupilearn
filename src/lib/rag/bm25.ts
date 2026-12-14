import { tokenizeForEmbedding } from "./embed";

/**
 * BM25 keyword index — the "keyword" half of hybrid search. Catches exact
 * curriculum terms (e.g. "LCM", "HCF", "photosynthesis") that embedding
 * similarity can blur.
 */
export interface Bm25Doc {
  id: string;
  text: string;
}

export class Bm25Index {
  private readonly docs: { id: string; tf: Map<string, number>; length: number }[] = [];
  private readonly df = new Map<string, number>();
  private avgLength = 0;

  constructor(
    docs: Bm25Doc[],
    private readonly k1 = 1.5,
    private readonly b = 0.75,
  ) {
    for (const d of docs) {
      const tokens = tokenizeForEmbedding(d.text);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      this.docs.push({ id: d.id, tf, length: tokens.length });
    }
    this.avgLength = this.docs.reduce((s, d) => s + d.length, 0) / Math.max(1, this.docs.length);
  }

  search(query: string, limit = 10): { id: string; score: number }[] {
    const terms = tokenizeForEmbedding(query);
    const n = this.docs.length;
    const results: { id: string; score: number }[] = [];
    for (const doc of this.docs) {
      let score = 0;
      for (const term of terms) {
        const f = doc.tf.get(term);
        if (!f) continue;
        const df = this.df.get(term) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += (idf * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * doc.length) / (this.avgLength || 1)));
      }
      if (score > 0) results.push({ id: doc.id, score });
    }
    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
