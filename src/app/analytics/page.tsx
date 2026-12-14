import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";

export const metadata: Metadata = {
  title: "Kupi — Learning analytics",
  description: "Student learning analytics: activity forecasting, topic statistics, learner segmentation and rule-based alerts.",
};

export default function AnalyticsPage() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-10 text-ink">
      <p className="text-sm text-ink-muted">
        <Link href="/docs" className="underline">/docs</Link> · Learning analytics
      </p>
      <h1 className="mt-1 font-display text-3xl">Learning analytics</h1>
      <p className="mt-2 max-w-3xl text-sm text-ink-soft">
        Statistics, forecasting (Holt exponential smoothing), k-means learner segmentation and rule-engine alerts computed in{" "}
        <code>src/lib/data/analytics.ts</code>. The same data powers Metabase and the Plotly Dash app in <code>data-platform/</code>.
      </p>
      <div className="mt-6"><AnalyticsDashboard /></div>
    </main>
  );
}
