import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isPlaceholderValue, type Env } from "../ai/providers/types";

/**
 * Storage targets (TypeScript side).
 *
 *   Relational (Postgres)  → Supabase (supabase/migrations) — learners, sessions, progress
 *   Vector DB (pgvector)   → Supabase / local pgvector container (src/lib/rag/vector-store.ts)
 *   Graph DB               → Neo4j (src/lib/curriculum/graph, src/lib/revision/neo4j)
 *   Cache / KV             → Redis via the Upstash REST API, in-memory fallback (below)
 *   NoSQL, Warehouse,
 *   Lakehouse              → MongoDB, DuckDB, Delta Lake in data-platform/kupi_data/storage
 */
export function getSupabase(env: Env = process.env as Env): SupabaseClient | null {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_ANON_KEY;
  if (isPlaceholderValue(url) || isPlaceholderValue(key)) return null;
  return createClient(url as string, key as string, { auth: { persistSession: false } });
}

export interface KeyValueCache {
  readonly backend: string;
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
}

export class MemoryCache implements KeyValueCache {
  readonly backend = "memory";
  private readonly map = new Map<string, { value: unknown; expires: number }>();
  async get<T>(key: string): Promise<T | null> {
    const hit = this.map.get(key);
    if (!hit || hit.expires < Date.now()) return null;
    return hit.value as T;
  }
  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.map.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  }
}

/** Redis cache over the Upstash REST protocol (works in serverless functions without TCP). */
export class UpstashRedisCache implements KeyValueCache {
  readonly backend = "redis";
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private async command(args: (string | number)[]): Promise<unknown> {
    const res = await this.fetchFn(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
    return ((await res.json()) as { result: unknown }).result;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.command(["GET", key]);
    return typeof raw === "string" ? (JSON.parse(raw) as T) : null;
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.command(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
  }
}

let cache: KeyValueCache | null = null;
export function getCache(env: Env = process.env as Env): KeyValueCache {
  if (cache) return cache;
  cache =
    !isPlaceholderValue(env.UPSTASH_REDIS_REST_URL) && !isPlaceholderValue(env.UPSTASH_REDIS_REST_TOKEN)
      ? new UpstashRedisCache(env.UPSTASH_REDIS_REST_URL as string, env.UPSTASH_REDIS_REST_TOKEN as string)
      : new MemoryCache();
  return cache;
}
