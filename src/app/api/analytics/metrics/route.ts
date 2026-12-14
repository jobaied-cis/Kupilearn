import { connection } from "next/server";
import { analyticsSnapshot } from "@/lib/platform/analytics-snapshot";

/** GET /api/analytics/metrics — statistics, forecast, learner segments and rule-engine alerts. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json(analyticsSnapshot());
}
