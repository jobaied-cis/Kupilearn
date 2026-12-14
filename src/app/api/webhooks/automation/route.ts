import { z } from "zod";
import { runTutorWorkflow } from "@/lib/agents/orchestrator";
import { analyticsSnapshot } from "@/lib/platform/analytics-snapshot";
import { verifySignature } from "@/lib/http/route-helpers";
import { logEvent } from "@/lib/observability";

/**
 * POST /api/webhooks/automation — inbound webhook for workflow automation
 * (n8n, Zapier, Apache Airflow, LangGraph jobs).
 *
 * Requests must be signed: header `x-kupi-signature: sha256=<HMAC of body>`
 * with KUPI_WEBHOOK_SECRET. Supported events:
 *   - learning_session.prepare  → run the tutor agents to pre-build a lesson + practice
 *   - analytics.snapshot        → return the current analytics snapshot (for reports)
 */
const Event = z.discriminatedUnion("event", [
  z.object({ event: z.literal("learning_session.prepare"), classLevel: z.number().int().min(6).max(10), topic: z.string().min(2).max(300), source: z.enum(["n8n", "zapier", "airflow", "langgraph", "manual"]) }),
  z.object({ event: z.literal("analytics.snapshot"), source: z.enum(["n8n", "zapier", "airflow", "langgraph", "manual"]) }),
]);

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  if (!verifySignature(process.env.KUPI_WEBHOOK_SECRET, raw, request.headers.get("x-kupi-signature"))) {
    return Response.json({ error: "INVALID_SIGNATURE" }, { status: 401 });
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return Response.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = Event.safeParse(json);
  if (!parsed.success) return Response.json({ error: "INVALID_EVENT", detail: parsed.error.message }, { status: 400 });
  logEvent("info", "automation.webhook", { event: parsed.data.event, source: parsed.data.source });
  if (parsed.data.event === "learning_session.prepare") {
    const result = await runTutorWorkflow({ message: `Explain ${parsed.data.topic} and give practice`, classLevel: parsed.data.classLevel });
    return Response.json({ ok: true, traceId: result.traceId, topic: result.topic, exercise: result.exercise });
  }
  return Response.json({ ok: true, snapshot: analyticsSnapshot() });
}
