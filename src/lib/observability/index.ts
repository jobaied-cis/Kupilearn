import { randomUUID } from "node:crypto";

/**
 * Operational observability: structured logging, AI usage monitoring, cost
 * tracking, error tracking and data lineage ("Lineage & observability",
 * "Cost & performance").
 *
 * - `logEvent` writes one JSON line per event (Vercel / any log drain can
 *   index it). Never logs student free text or secrets — callers pass ids
 *   and counts only.
 * - `UsageLedger` aggregates tokens, cache hits, latency and estimated cost
 *   per provider; exposed at GET /api/ai/usage and on the /docs dashboard.
 * - `LineageRecorder` records which sources, chunks, model and prompt
 *   version produced each AI answer, so any answer can be traced back.
 */
export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEvent {
  ts: string;
  level: LogLevel;
  event: string;
  traceId?: string;
  [key: string]: unknown;
}

const SECRET_KEYS = /key|token|secret|password|authorization/i;

export function logEvent(level: LogLevel, event: string, fields: Record<string, unknown> = {}): LogEvent {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) safe[k] = SECRET_KEYS.test(k) ? "[redacted]" : v;
  const entry: LogEvent = { ts: new Date().toISOString(), level, event, ...safe };
  if (process.env.KUPI_LOG_SILENT !== "true") {
    const line = JSON.stringify(entry);
    // MCP stdio servers must keep stdout for protocol frames only.
    if (level === "error" || process.env.KUPI_LOG_TO_STDERR === "true") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  }
  return entry;
}

export function newTraceId(): string {
  return randomUUID();
}

/** USD per 1M tokens (input, cached input, output) used for cost estimates. Override via KUPI_PRICING_JSON. */
export const DEFAULT_PRICING: Record<string, { input: number; cachedInput: number; output: number }> = {
  "anthropic-claude": { input: 4, cachedInput: 0.2, output: 20 },
  "openai-chatgpt": { input: 0.25, cachedInput: 0.025, output: 2 },
  "google-gemini": { input: 0.3, cachedInput: 0.075, output: 2.5 },
  deepseek: { input: 0.28, cachedInput: 0.028, output: 0.42 },
  "moonshot-kimi": { input: 0.6, cachedInput: 0.15, output: 2.5 },
  "xai-grok": { input: 3, cachedInput: 0.75, output: 15 },
  "alibaba-qwen": { input: 0.4, cachedInput: 0.1, output: 1.2 },
  "meta-llama": { input: 0.2, cachedInput: 0.2, output: 0.6 },
};

export interface UsageRecord {
  provider: string;
  model: string;
  task: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  latencyMs: number;
  ok: boolean;
}

export class UsageLedger {
  private readonly records: UsageRecord[] = [];

  record(r: UsageRecord): void {
    this.records.push(r);
    if (this.records.length > 5000) this.records.shift();
  }

  static costUsd(r: Pick<UsageRecord, "provider" | "inputTokens" | "cachedInputTokens" | "outputTokens">): number {
    const p = DEFAULT_PRICING[r.provider];
    if (!p) return 0; // local runtimes: no per-token cost
    const uncached = Math.max(0, r.inputTokens - r.cachedInputTokens);
    return (uncached * p.input + r.cachedInputTokens * p.cachedInput + r.outputTokens * p.output) / 1_000_000;
  }

  summary() {
    const byProvider: Record<string, { calls: number; errors: number; inputTokens: number; cachedInputTokens: number; outputTokens: number; costUsd: number; avgLatencyMs: number }> = {};
    for (const r of this.records) {
      const s = (byProvider[r.provider] ??= { calls: 0, errors: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, costUsd: 0, avgLatencyMs: 0 });
      s.avgLatencyMs = (s.avgLatencyMs * s.calls + r.latencyMs) / (s.calls + 1);
      s.calls += 1;
      if (!r.ok) s.errors += 1;
      s.inputTokens += r.inputTokens;
      s.cachedInputTokens += r.cachedInputTokens;
      s.outputTokens += r.outputTokens;
      s.costUsd += UsageLedger.costUsd(r);
    }
    return { totalCalls: this.records.length, byProvider };
  }
}

export interface LineageRecord {
  traceId: string;
  at: string;
  question: { language: string; chars: number };
  retrieval: { mode: string; chunkIds: string[]; sources: string[] };
  generation: { provider: string; model: string; promptPrefixHash: string; offline: boolean };
  guardrails: string[];
}

export class LineageRecorder {
  private readonly records: LineageRecord[] = [];
  add(r: LineageRecord): void {
    this.records.push(r);
    if (this.records.length > 1000) this.records.shift();
  }
  get(traceId: string): LineageRecord | undefined {
    return this.records.find((r) => r.traceId === traceId);
  }
  recent(n = 20): LineageRecord[] {
    return this.records.slice(-n);
  }
}

export const usageLedger = new UsageLedger();
export const lineage = new LineageRecorder();
