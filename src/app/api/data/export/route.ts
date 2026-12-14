import { connection } from "next/server";
import { dataLake, toCsv } from "@/lib/data/ingestion";
import { syntheticLearningRecords } from "@/lib/data/analytics";

/**
 * GET /api/data/export?format=csv|json&source=uploaded|synthetic — data export
 * for guardians, teachers and BI tools (Metabase, Dash, Observable).
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  const params = new URL(request.url).searchParams;
  const rows = params.get("source") === "synthetic" ? syntheticLearningRecords() : dataLake.silver;
  if (params.get("format") === "csv") {
    return new Response(toCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": "attachment; filename=kupi-learning-records.csv" } });
  }
  return Response.json({ count: rows.length, records: rows });
}
