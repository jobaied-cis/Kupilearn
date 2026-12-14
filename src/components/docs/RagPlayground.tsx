"use client";

import { useState } from "react";

/** Interactive demo of the RAG workflow: POST /api/rag/ask, then show answer, sources, model and token savings. */
interface RagResponse {
  answer: string;
  grounded: boolean;
  mode: string;
  sources: { id: string; path: string; score: number; signals?: { vector?: number; keyword?: number; graph?: number } }[];
  generation: { provider: string; model: string; offline: boolean };
  tokenOptimization: { tokensBefore: number; tokensAfter: number; removedDuplicates: number; topConcepts: string[] };
  guardrails: { inputFlags: string[]; disclosure: string };
}

const EXAMPLES = ["How do I add fractions with unlike denominators?", "ভগ্নাংশ যোগ কীভাবে করব?", "How do plants make food by photosynthesis?"];

export function RagPlayground() {
  const [question, setQuestion] = useState(EXAMPLES[0] as string);
  const [mode, setMode] = useState<"advanced" | "naive">("advanced");
  const [res, setRes] = useState<RagResponse | null>(null);
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      const r = await fetch("/api/rag/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, mode, classLevel: question.includes("photosynthesis") ? 7 : 6 }) });
      setRes((await r.json()) as RagResponse);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-paper-edge bg-white/70 p-5">
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((e) => (
          <button key={e} type="button" onClick={() => setQuestion(e)} className="rounded-full border border-paper-edge px-3 py-1 text-xs text-ink-soft hover:bg-paper-deep">
            {e}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="rag-q">Question</label>
        <input id="rag-q" value={question} onChange={(e) => setQuestion(e.target.value)} className="flex-1 rounded-xl border border-paper-edge bg-white px-3 py-2 text-sm" />
        <select aria-label="Retrieval mode" value={mode} onChange={(e) => setMode(e.target.value as "advanced" | "naive")} className="rounded-xl border border-paper-edge bg-white px-3 py-2 text-sm">
          <option value="advanced">Advanced (hybrid + graph + rerank)</option>
          <option value="naive">Naive RAG</option>
        </select>
        <button type="button" onClick={ask} disabled={busy} className="rounded-xl bg-night px-4 py-2 text-sm font-semibold text-flame disabled:opacity-60">
          {busy ? "Asking…" : "Ask Kupi"}
        </button>
      </div>
      {res && (
        <div className="mt-4 space-y-3 text-sm">
          <p className="whitespace-pre-wrap text-ink">{res.answer}</p>
          <p className="text-xs text-ink-muted">
            Answered by <strong>{res.generation.provider}</strong>
            {res.generation.offline ? " (extractive, no LLM configured)" : ` · ${res.generation.model}`} · grounded: {String(res.grounded)} · tokens{" "}
            {res.tokenOptimization.tokensBefore} → {res.tokenOptimization.tokensAfter} · duplicates removed {res.tokenOptimization.removedDuplicates}
          </p>
          <ul className="space-y-1">
            {res.sources.map((s) => (
              <li key={s.id} className="rounded-lg bg-paper-deep px-3 py-1.5 text-xs text-ink-soft">
                {s.path} — score {s.score.toFixed(3)}
                {s.signals && ` (vector ${s.signals.vector?.toFixed(2) ?? "–"}, keyword ${s.signals.keyword?.toFixed(2) ?? "–"}, graph ${s.signals.graph?.toFixed(2) ?? "–"})`}
              </li>
            ))}
          </ul>
          {res.guardrails.disclosure && <p className="text-xs italic text-ink-muted">{res.guardrails.disclosure}</p>}
        </div>
      )}
    </div>
  );
}
