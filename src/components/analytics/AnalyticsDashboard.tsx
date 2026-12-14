"use client";

import { useEffect, useRef, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalyticsSnapshot } from "@/lib/platform/analytics-snapshot";

/**
 * Learning analytics dashboard — four open-source visualization libraries,
 * each used where it fits best:
 *   Recharts        daily activity + 7-day Holt forecast (React-native line chart)
 *   Chart.js        average score per topic (canvas bar chart)
 *   Apache ECharts  learner segments from k-means clustering (pie)
 *   Observable Plot accuracy vs. engagement scatter, coloured by segment
 * Data: GET /api/analytics/metrics (synthetic seeded data until real records are uploaded).
 */
const PALETTE = ["#2459c7", "#e8731a", "#267a4d", "#e4486f", "#47428a"];
/** One fixed colour per learner segment, shared by the ECharts pie and the Observable Plot scatter. */
const SEGMENT_COLORS: Record<string, string> = { confident: "#2459c7", practising: "#267a4d", steady: "#47428a", needs_support: "#e8731a" };

function ChartJsTopicBars({ data }: { data: AnalyticsSnapshot["topics"] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let chart: { destroy(): void } | undefined;
    void import("chart.js/auto").then(({ default: Chart }) => {
      if (!canvas.current) return;
      chart = new Chart(canvas.current, {
        type: "bar",
        data: {
          labels: data.map((t) => t.topicId.replace(/^c\d+-/, "")),
          datasets: [{ label: "Mean score", data: data.map((t) => Number((t.mean * 100).toFixed(1))), backgroundColor: PALETTE[0] }],
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 100, title: { display: true, text: "%" } } }, plugins: { legend: { display: false } } },
      });
    });
    return () => chart?.destroy();
  }, [data]);
  return <canvas ref={canvas} aria-label="Average score per topic (Chart.js)" role="img" />;
}

function EChartsSegments({ counts }: { counts: Record<string, number> }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dispose: (() => void) | undefined;
    void import("echarts").then((echarts) => {
      if (!el.current) return;
      const chart = echarts.init(el.current);
      chart.setOption({
        tooltip: { trigger: "item" },
        series: [{ type: "pie", radius: ["40%", "70%"], data: Object.entries(counts).map(([name, value]) => ({ name: name.replace("_", " "), value, itemStyle: { color: SEGMENT_COLORS[name] ?? "#5e5b73" } })), label: { formatter: "{b}: {c}" } }],
      });
      const onResize = () => chart.resize();
      window.addEventListener("resize", onResize);
      dispose = () => {
        window.removeEventListener("resize", onResize);
        chart.dispose();
      };
    });
    return () => dispose?.();
  }, [counts]);
  return <div ref={el} className="h-full w-full" role="img" aria-label="Learner segments (Apache ECharts)" />;
}

function ObservableScatter({ segments }: { segments: AnalyticsSnapshot["segments"] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let node: Element | undefined;
    void import("@observablehq/plot").then((Plot) => {
      if (!el.current) return;
      node = Plot.plot({
        width: el.current.clientWidth || 480,
        height: 260,
        grid: true,
        x: { label: "Accuracy →", domain: [0, 1] },
        y: { label: "↑ Activities completed", tickFormat: "d" },
        color: { legend: true, domain: Object.keys(SEGMENT_COLORS), range: Object.values(SEGMENT_COLORS) },
        marks: [Plot.dot(segments, { x: "accuracy", y: "activities", fill: "segment", r: 5, tip: true })],
      });
      el.current.replaceChildren(node);
    });
    return () => node?.remove();
  }, [segments]);
  return <div ref={el} role="img" aria-label="Accuracy vs engagement (Observable Plot)" />;
}

function Card({ title, lib, children, className = "h-72" }: { title: string; lib: string; children: React.ReactNode; className?: string }) {
  return (
    <section className="rounded-2xl border border-paper-edge bg-white/80 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-xs text-ink-muted">{lib}</span>
      </div>
      <div className={`mt-3 ${className}`}>{children}</div>
    </section>
  );
}

export function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsSnapshot | null>(null);
  useEffect(() => {
    void fetch("/api/analytics/metrics").then(async (r) => setData((await r.json()) as AnalyticsSnapshot));
  }, []);
  if (!data) return <p className="text-ink-muted">Loading analytics…</p>;

  const timeline = [
    ...data.series.map((d) => ({ date: d.date.slice(5), actual: d.activities })),
    ...data.forecast.map((d) => ({ date: d.date.slice(5), forecast: d.activities })),
  ];

  return (
    <div className="space-y-6">
      {data.source === "synthetic" && (
        <p className="rounded-xl bg-marigold-soft px-4 py-2 text-sm text-ink-soft">
          Showing a seeded <strong>synthetic</strong> demo dataset — upload real records via <code>POST /api/data/upload</code> to replace it.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-night p-4 text-paper"><p className="text-xs uppercase text-paper/70">Learning records</p><p className="font-display text-3xl">{data.totals.records}</p></div>
        <div className="rounded-2xl bg-night p-4 text-paper"><p className="text-xs uppercase text-paper/70">Learners</p><p className="font-display text-3xl">{data.totals.learners}</p></div>
        <div className="rounded-2xl bg-night p-4 text-paper"><p className="text-xs uppercase text-paper/70">Average score</p><p className="font-display text-3xl">{(data.totals.avgScore * 100).toFixed(0)}%</p></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Daily activity & 7-day forecast" lib="Recharts">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="actual" stroke={PALETTE[0]} dot={false} name="Activities" />
              <Line type="monotone" dataKey="forecast" stroke={PALETTE[1]} strokeDasharray="6 4" dot={false} name="Forecast (Holt)" />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Average score per topic" lib="Chart.js"><ChartJsTopicBars data={data.topics} /></Card>
        <Card title="Learner segments (k-means)" lib="Apache ECharts"><EChartsSegments counts={data.segmentCounts} /></Card>
        <Card title="Accuracy vs. engagement" lib="Observable Plot" className="min-h-72"><ObservableScatter segments={data.segments} /></Card>
      </div>
      <section className="rounded-2xl border border-paper-edge bg-white/80 p-4">
        <h2 className="font-semibold">Rule-engine alerts</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {data.alerts.slice(0, 8).map((a, i) => (
            <li key={i} className={a.severity === "warning" ? "text-ember" : "text-kolapata"}>
              [{a.rule}] {a.studentId ?? a.topicId}: {a.message}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
