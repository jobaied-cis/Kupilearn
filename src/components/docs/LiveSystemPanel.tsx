"use client";

import { useEffect, useState } from "react";

/** Live system dashboard for /docs — polls GET /api/system/status. */
interface Status {
  generatedAt: string;
  features: { total: number; implemented: number; integrated: number; process: number };
  llm: { providers: number; configured: string[]; defaultProvider: string; usage: { totalCalls: number } };
  rag: { chunks: number; knowledgeGraph: { nodes: number; edges: number }; retrievers: string[] };
  mcpServers: { name: string; tools: readonly string[] }[];
}

export function LiveSystemPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/system/status")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((s: Status) => alive && setStatus(s))
        .catch((e: Error) => alive && setError(e.message));
    void load();
    const id = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (error) return <p className="text-sm text-coral">Live status unavailable: {error}</p>;
  if (!status) return <p className="text-sm text-ink-muted">Loading live system status…</p>;

  const tiles = [
    { label: "Features mapped to code", value: status.features.total, hint: `${status.features.implemented} implemented · ${status.features.integrated} integrated` },
    { label: "LLM providers & runtimes", value: status.llm.providers, hint: `${status.llm.configured.length} configured here · default ${status.llm.defaultProvider}` },
    { label: "Curriculum chunks indexed", value: status.rag.chunks, hint: `${status.rag.knowledgeGraph.nodes} graph nodes · ${status.rag.knowledgeGraph.edges} edges` },
    { label: "MCP servers / tools", value: `${status.mcpServers.length} / ${status.mcpServers.reduce((s, m) => s + m.tools.length, 0)}`, hint: "stdio + Streamable HTTP" },
  ];

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl border border-paper-edge bg-white/70 p-4">
            <p className="text-xs uppercase tracking-wide text-ink-muted">{t.label}</p>
            <p className="mt-1 font-display text-3xl text-ink">{t.value}</p>
            <p className="mt-1 text-xs text-ink-soft">{t.hint}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        Retrievers: {status.rag.retrievers.join(" → ")} · AI calls this instance: {status.llm.usage.totalCalls} · updated{" "}
        {new Date(status.generatedAt).toLocaleTimeString()}
      </p>
    </div>
  );
}
