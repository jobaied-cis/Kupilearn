import { connection } from "next/server";
import { analyticsSnapshot } from "@/lib/platform/analytics-snapshot";
import { logEvent } from "@/lib/observability";

/**
 * GET /api/cron/daily-digest — scheduled job (Vercel Cron, see vercel.json).
 * Computes the daily learning digest (alerts + forecast) for teachers.
 * Vercel sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const snapshot = analyticsSnapshot();
  logEvent("info", "cron.daily_digest", { alerts: snapshot.alerts.length, source: snapshot.source });
  return Response.json({ ok: true, generatedAt: new Date().toISOString(), alerts: snapshot.alerts, forecast: snapshot.forecast });
}
