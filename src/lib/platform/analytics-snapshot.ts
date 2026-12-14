import { dailySeries, holtForecast, runAlertRules, segmentLearners, syntheticLearningRecords, topicStatistics } from "../data/analytics";
import { dataLake } from "../data/ingestion";

/**
 * Analytics snapshot behind /analytics, /api/analytics/metrics, the daily
 * cron digest and the automation webhook. Uses uploaded records when there
 * are any; otherwise a seeded synthetic dataset, labelled `source: "synthetic"`
 * so it is never mistaken for real learner data.
 */
export function analyticsSnapshot() {
  const uploaded = dataLake.silver;
  const records = uploaded.length >= 10 ? uploaded : syntheticLearningRecords();
  const series = dailySeries(records);
  const forecastValues = holtForecast(series.map((d) => d.activities), 7);
  const lastDate = series.at(-1)?.date ?? new Date().toISOString().slice(0, 10);
  const forecast = forecastValues.map((v, i) => ({
    date: new Date(Date.parse(lastDate) + (i + 1) * 86_400_000).toISOString().slice(0, 10),
    activities: Number(v.toFixed(1)),
  }));
  const segments = segmentLearners(records);
  return {
    source: uploaded.length >= 10 ? ("uploaded" as const) : ("synthetic" as const),
    totals: { records: records.length, learners: new Set(records.map((r) => r.studentId)).size, avgScore: Number((records.reduce((s, r) => s + r.score, 0) / Math.max(1, records.length)).toFixed(3)) },
    topics: topicStatistics(records),
    series,
    forecast,
    segments,
    segmentCounts: segments.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.segment]: (acc[s.segment] ?? 0) + 1 }), {}),
    alerts: runAlertRules(records),
  };
}

export type AnalyticsSnapshot = ReturnType<typeof analyticsSnapshot>;
