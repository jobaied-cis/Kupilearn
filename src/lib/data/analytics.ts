import { createRng } from "../practice/engine";
import type { LearningRecord } from "./ingestion";

/**
 * Insights — non-AI analytics + lightweight ML over learning records.
 *
 *   Statistical analysis : mean, standard deviation, percentiles per topic
 *   Forecasting          : Holt's linear exponential smoothing of daily activity
 *   Clustering           : k-means learner segmentation (accuracy × engagement)
 *   Rule engine          : deterministic alerts for teachers/guardians
 *
 * The Python platform (data-platform/kupi_data/insights) runs the heavier
 * models: scikit-learn / XGBoost mastery prediction, PyTorch knowledge
 * tracing, Prophet/statsmodels forecasting.
 */
export function describe(values: number[]) {
  const n = values.length;
  if (n === 0) return { n, mean: 0, std: 0, p25: 0, median: 0, p75: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((s, x) => s + x, 0) / n;
  const std = Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / n);
  const q = (p: number) => {
    const idx = (n - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return (sorted[lo] as number) + ((sorted[hi] as number) - (sorted[lo] as number)) * (idx - lo);
  };
  return { n, mean, std, p25: q(0.25), median: q(0.5), p75: q(0.75) };
}

export function topicStatistics(records: LearningRecord[]) {
  const byTopic = new Map<string, number[]>();
  for (const r of records) byTopic.set(r.topicId, [...(byTopic.get(r.topicId) ?? []), r.score]);
  return [...byTopic.entries()].map(([topicId, scores]) => ({ topicId, ...describe(scores) })).sort((a, b) => a.mean - b.mean);
}

export function dailySeries(records: LearningRecord[]): { date: string; activities: number; avgScore: number }[] {
  const byDay = new Map<string, number[]>();
  for (const r of records) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r.score]);
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, scores]) => ({ date, activities: scores.length, avgScore: scores.reduce((s, x) => s + x, 0) / scores.length }));
}

/** Holt's linear trend forecasting. */
export function holtForecast(series: number[], horizon: number, alpha = 0.5, beta = 0.3): number[] {
  if (series.length === 0) return Array(horizon).fill(0);
  let level = series[0] as number;
  let trend = series.length > 1 ? (series[1] as number) - level : 0;
  for (let i = 1; i < series.length; i += 1) {
    const prevLevel = level;
    level = alpha * (series[i] as number) + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }
  return Array.from({ length: horizon }, (_, h) => Math.max(0, level + (h + 1) * trend));
}

export interface LearnerFeatures {
  studentId: string;
  accuracy: number;
  /** Total learning activities completed (engagement). */
  activities: number;
  activeDays: number;
}

export function learnerFeatures(records: LearningRecord[]): LearnerFeatures[] {
  const byStudent = new Map<string, LearningRecord[]>();
  for (const r of records) byStudent.set(r.studentId, [...(byStudent.get(r.studentId) ?? []), r]);
  return [...byStudent.entries()].map(([studentId, rs]) => ({
    studentId,
    accuracy: rs.reduce((s, r) => s + r.score, 0) / rs.length,
    activities: rs.length,
    activeDays: new Set(rs.map((r) => r.date)).size,
  }));
}

/** k-means clustering (k-means++-style deterministic seeding) for learner segmentation. */
export function kMeans(points: number[][], k: number, iterations = 25): { labels: number[]; centroids: number[][] } {
  if (points.length === 0) return { labels: [], centroids: [] };
  const dist = (a: number[], b: number[]) => a.reduce((s, x, i) => s + (x - (b[i] as number)) ** 2, 0);
  const centroids: number[][] = [points[0] as number[]];
  while (centroids.length < Math.min(k, points.length)) {
    let best = points[0] as number[];
    let bestD = -1;
    for (const p of points) {
      const d = Math.min(...centroids.map((c) => dist(p, c)));
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    centroids.push(best);
  }
  let labels = points.map(() => 0);
  for (let it = 0; it < iterations; it += 1) {
    labels = points.map((p) => centroids.map((c) => dist(p, c)).reduce((bi, d, i, arr) => (d < (arr[bi] as number) ? i : bi), 0));
    centroids.forEach((_, ci) => {
      const members = points.filter((_, i) => labels[i] === ci);
      if (members.length) centroids[ci] = (members[0] as number[]).map((__, d) => members.reduce((s, m) => s + (m[d] as number), 0) / members.length);
    });
  }
  return { labels, centroids };
}

export function segmentLearners(records: LearningRecord[]) {
  const features = learnerFeatures(records);
  const maxAct = Math.max(1, ...features.map((f) => f.activities));
  const { labels, centroids } = kMeans(features.map((f) => [f.accuracy, f.activities / maxAct]), 3);
  const names = centroids.map(([acc = 0, eng = 0]) => (acc >= 0.75 ? "confident" : acc >= 0.5 ? (eng >= 0.5 ? "practising" : "steady") : "needs_support"));
  return features.map((f, i) => ({ ...f, segment: names[labels[i] as number] ?? "steady" }));
}

export interface Alert {
  rule: string;
  studentId?: string;
  topicId?: string;
  severity: "info" | "warning";
  message: string;
}

/** Rule engine / heuristics (non-AI): transparent, explainable alerts. */
export function runAlertRules(records: LearningRecord[]): Alert[] {
  const alerts: Alert[] = [];
  for (const t of topicStatistics(records)) {
    if (t.n >= 5 && t.mean < 0.5) alerts.push({ rule: "topic_low_mean", topicId: t.topicId, severity: "warning", message: `Class average on ${t.topicId} is ${(t.mean * 100).toFixed(0)}%` });
  }
  for (const f of learnerFeatures(records)) {
    if (f.accuracy < 0.4) alerts.push({ rule: "learner_struggling", studentId: f.studentId, severity: "warning", message: `Accuracy ${(f.accuracy * 100).toFixed(0)}% — suggest a review session` });
    if (f.accuracy >= 0.9) alerts.push({ rule: "learner_ready_to_advance", studentId: f.studentId, severity: "info", message: "Consistently above 90% — ready for the next topic" });
  }
  return alerts;
}

/** Synthetic (AI-free, seeded) demo dataset, clearly labelled — used for the analytics dashboard demo. */
export function syntheticLearningRecords(days = 21, students = 24, seed = "kupi-demo"): LearningRecord[] {
  const rng = createRng(seed);
  const topics = ["c6-math-factors", "c6-math-fractions", "c6-math-equations", "c6-math-area", "c6-sci-plants"];
  const start = Date.UTC(2026, 10, 16);
  const out: LearningRecord[] = [];
  for (let s = 0; s < students; s += 1) {
    const ability = 0.35 + rng() * 0.6;
    const engagement = 0.3 + rng() * 0.7;
    for (let d = 0; d < days; d += 1) {
      if (rng() > engagement) continue;
      const growth = d * 0.008;
      out.push({
        studentId: `demo_${String(s + 1).padStart(3, "0")}`,
        classLevel: 6,
        topicId: topics[Math.floor(rng() * topics.length)] as string,
        activity: (["practice", "quiz", "game", "lesson"] as const)[Math.floor(rng() * 4)]!,
        score: Math.max(0, Math.min(1, Number((ability + growth + (rng() - 0.5) * 0.3).toFixed(2)))),
        durationSec: 120 + Math.floor(rng() * 900),
        date: new Date(start + d * 86_400_000).toISOString().slice(0, 10),
      });
    }
  }
  return out;
}
