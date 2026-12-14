import { createHash } from "node:crypto";
import { z } from "zod";
import { fromBengaliDigits } from "../adaptation/bengali-language";

/**
 * Data acquisition → parsing → cleaning → schema validation (TypeScript side).
 *
 * Handles the formats teachers upload through the app (CSV, JSON, JSONL,
 * Markdown tables). Heavier formats — XLSX, PDF, images (OCR), audio (Whisper
 * speech-to-text), HTML scraping — are processed by the Python data platform
 * in data-platform/kupi_data and land in the same schema.
 *
 * Records flow through lakehouse-style layers (medallion architecture):
 *   bronze = raw parsed rows, silver = cleaned + validated, gold = aggregates.
 */
export const LearningRecordSchema = z.object({
  studentId: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/),
  classLevel: z.coerce.number().int().min(6).max(10),
  topicId: z.string().min(1).max(64),
  activity: z.enum(["lesson", "practice", "quiz", "game", "interactive", "homework"]),
  score: z.coerce.number().min(0).max(1),
  durationSec: z.coerce.number().int().min(0).max(36_000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type LearningRecord = z.infer<typeof LearningRecordSchema>;

export type SourceFormat = "csv" | "json" | "jsonl" | "markdown";

/** RFC-4180-style CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ""])));
}

/** Parses a Markdown pipe table into rows. */
export function parseMarkdownTable(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().startsWith("|"));
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const [header, , ...body] = lines;
  if (!header) return [];
  const keys = cells(header);
  return body.map((l) => Object.fromEntries(keys.map((k, i) => [k, cells(l)[i] ?? ""])));
}

export function parseRecords(text: string, format: SourceFormat): Record<string, unknown>[] {
  switch (format) {
    case "csv":
      return parseCsv(text);
    case "markdown":
      return parseMarkdownTable(text);
    case "jsonl":
      return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l) as Record<string, unknown>);
    case "json": {
      const data = JSON.parse(text) as unknown;
      return Array.isArray(data) ? (data as Record<string, unknown>[]) : [data as Record<string, unknown>];
    }
  }
}

/** Cleaning & enrichment: trims, normalises Bengali digits, percent → 0..1 scores, ISO dates. */
export function cleanRecord(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim().replace(/[\s-]+(\w)/g, (_, c: string) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase());
    out[key] = typeof v === "string" ? fromBengaliDigits(v.trim()) : v;
  }
  if (typeof out.score === "string" && out.score.endsWith("%")) out.score = Number(out.score.slice(0, -1)) / 100;
  else if (Number(out.score) > 1) out.score = Number(out.score) / 100;
  if (typeof out.date === "string" && /^\d{2}\/\d{2}\/\d{4}$/.test(out.date)) {
    const [d, m, y] = out.date.split("/");
    out.date = `${y}-${m}-${d}`;
  }
  if (typeof out.activity === "string") out.activity = out.activity.toLowerCase();
  return out;
}

export interface IngestionReport {
  batchId: string;
  format: SourceFormat;
  received: number;
  accepted: number;
  duplicates: number;
  rejected: { row: number; error: string }[];
  records: LearningRecord[];
}

const recordKey = (r: LearningRecord) => `${r.studentId}|${r.topicId}|${r.activity}|${r.date}|${r.score}`;

export function ingest(text: string, format: SourceFormat): IngestionReport {
  const batchId = `batch_${createHash("sha256").update(text).digest("hex").slice(0, 12)}`;
  const raw = parseRecords(text, format);
  const seen = new Set<string>();
  const records: LearningRecord[] = [];
  const rejected: IngestionReport["rejected"] = [];
  let duplicates = 0;
  raw.forEach((row, i) => {
    const parsed = LearningRecordSchema.safeParse(cleanRecord(row));
    if (!parsed.success) {
      rejected.push({ row: i + 1, error: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") });
      return;
    }
    const key = recordKey(parsed.data);
    if (seen.has(key)) {
      duplicates += 1;
      return;
    }
    seen.add(key);
    records.push(parsed.data);
  });
  return { batchId, format, received: raw.length, accepted: records.length, duplicates, rejected, records };
}

/** In-process lakehouse with bronze/silver layers (persisted by the Python platform to Delta Lake / DuckDB). */
export class LearningDataLake {
  readonly bronze: { batchId: string; receivedAt: string; rows: number }[] = [];
  readonly silver: LearningRecord[] = [];

  append(report: IngestionReport): void {
    this.bronze.push({ batchId: report.batchId, receivedAt: new Date().toISOString(), rows: report.received });
    const existing = new Set(this.silver.map(recordKey));
    for (const r of report.records) if (!existing.has(recordKey(r))) this.silver.push(r);
  }
}

export const dataLake = new LearningDataLake();

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const keys = Object.keys(rows[0] as object);
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
}
