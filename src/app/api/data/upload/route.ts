import { dataLake, ingest, type SourceFormat } from "@/lib/data/ingestion";
import { rateLimited } from "@/lib/http/route-helpers";
import { lineage, newTraceId } from "@/lib/observability";

/**
 * POST /api/data/upload?format=csv|json|jsonl|markdown — bulk upload intake.
 * Parses, cleans (Bengali digits, % scores, dd/mm/yyyy dates), validates each
 * row against LearningRecordSchema, deduplicates, and appends accepted rows
 * to the lakehouse silver layer. Returns a per-row ingestion report.
 * Max 1 MB. XLSX/PDF/image/audio uploads go through the Python data platform.
 */
const FORMATS: SourceFormat[] = ["csv", "json", "jsonl", "markdown"];

export async function POST(request: Request): Promise<Response> {
  if (rateLimited(request, "upload", 10)) return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  const format = (new URL(request.url).searchParams.get("format") ?? "csv") as SourceFormat;
  if (!FORMATS.includes(format)) return Response.json({ error: "UNSUPPORTED_FORMAT", supported: FORMATS }, { status: 400 });
  const text = await request.text();
  if (text.length > 1_000_000) return Response.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  try {
    const report = ingest(text, format);
    dataLake.append(report);
    lineage.add({
      traceId: newTraceId(),
      at: new Date().toISOString(),
      question: { language: "n/a", chars: text.length },
      retrieval: { mode: `upload:${format}`, chunkIds: [report.batchId], sources: ["user_upload"] },
      generation: { provider: "none", model: "none", promptPrefixHash: "", offline: true },
      guardrails: report.rejected.length ? ["rows_rejected"] : [],
    });
    return Response.json({
      batchId: report.batchId,
      format: report.format,
      received: report.received,
      accepted: report.accepted,
      duplicates: report.duplicates,
      rejected: report.rejected,
      silverLayerSize: dataLake.silver.length,
    });
  } catch (error) {
    return Response.json({ error: "PARSE_FAILED", detail: error instanceof Error ? error.message : "unknown" }, { status: 400 });
  }
}
