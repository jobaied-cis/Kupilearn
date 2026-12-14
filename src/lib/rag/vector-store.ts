import { embedText, embeddingCosine, EMBEDDING_MODEL } from "./embed";

/**
 * Vector Database layer.
 *
 * - `InMemoryVectorStore`: cosine search over embeddings held in process
 *   (default; used offline, in tests and on Vercel functions).
 * - `SupabasePgVectorStore`: PostgreSQL + pgvector hosted on Supabase. Rows
 *   live in `rag_chunks` (supabase/migrations/0001_kupi_core.sql) and are
 *   searched by the `match_rag_chunks` SQL function using the `<=>` cosine
 *   operator with an HNSW index. The same schema runs on the local
 *   `pgvector/pgvector` container in docker-compose.yml.
 */
export interface VectorRecord {
  id: string;
  text: string;
  embedding: number[];
  metadata: Record<string, string | number>;
}

export interface VectorMatch {
  id: string;
  score: number;
  metadata: Record<string, string | number>;
}

export interface VectorStore {
  readonly name: string;
  upsert(records: VectorRecord[]): Promise<void>;
  query(embedding: number[], opts?: { limit?: number; filter?: Record<string, string | number> }): Promise<VectorMatch[]>;
}

export class InMemoryVectorStore implements VectorStore {
  readonly name = "in-memory";
  private readonly records = new Map<string, VectorRecord>();

  async upsert(records: VectorRecord[]): Promise<void> {
    for (const r of records) this.records.set(r.id, r);
  }

  async query(embedding: number[], opts: { limit?: number; filter?: Record<string, string | number> } = {}): Promise<VectorMatch[]> {
    const filter = opts.filter ?? {};
    return [...this.records.values()]
      .filter((r) => Object.entries(filter).every(([k, v]) => r.metadata[k] === v))
      .map((r) => ({ id: r.id, score: embeddingCosine(embedding, r.embedding), metadata: r.metadata }))
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.limit ?? 10);
  }

  size(): number {
    return this.records.size;
  }
}

/** Minimal shape of the Supabase client used here (lets tests inject a fake). */
export interface SupabaseLike {
  from(table: string): { upsert(rows: unknown[]): PromiseLike<{ error: { message: string } | null }> };
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export class SupabasePgVectorStore implements VectorStore {
  readonly name = "supabase-pgvector";
  constructor(private readonly client: SupabaseLike) {}

  async upsert(records: VectorRecord[]): Promise<void> {
    const { error } = await this.client.from("rag_chunks").upsert(
      records.map((r) => ({
        id: r.id,
        text: r.text,
        embedding: r.embedding,
        embedding_model: EMBEDDING_MODEL,
        class_level: r.metadata.classLevel ?? 0,
        subject: r.metadata.subject ?? "",
        chapter_id: r.metadata.chapterId ?? "",
        chapter_title: r.metadata.chapter ?? "",
      })),
    );
    if (error) throw new Error(`pgvector upsert failed: ${error.message}`);
  }

  async query(embedding: number[], opts: { limit?: number; filter?: Record<string, string | number> } = {}): Promise<VectorMatch[]> {
    const { data, error } = await this.client.rpc("match_rag_chunks", {
      query_embedding: embedding,
      match_count: opts.limit ?? 10,
      filter_class_level: opts.filter?.classLevel ?? null,
    });
    if (error) throw new Error(`pgvector query failed: ${error.message}`);
    return ((data as { id: string; similarity: number; chapter_id: string; class_level: number }[]) ?? []).map((row) => ({
      id: row.id,
      score: row.similarity,
      metadata: { chapterId: row.chapter_id, classLevel: row.class_level },
    }));
  }
}

export function toVectorRecords(items: { id: string; text: string; metadata: Record<string, string | number> }[]): VectorRecord[] {
  return items.map((i) => ({ ...i, embedding: embedText(i.text) }));
}
