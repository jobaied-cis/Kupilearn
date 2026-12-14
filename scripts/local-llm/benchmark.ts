/**
 * Local LLM benchmark: sends the same Bengali + English tutoring prompts to
 * every enabled local runtime (Ollama, LM Studio, vLLM, llama.cpp, MLX,
 * GPT4All, TGI, TensorRT-LLM) and reports latency, output tokens and the
 * heuristic judge score. Only runtimes with <RUNTIME>_ENABLED=true are tried.
 *   OLLAMA_ENABLED=true npm run llm:benchmark
 */
import { LOCAL_RUNTIME_PROVIDERS } from "../../src/lib/ai/providers/local-runtimes";
import { buildTutorSystemPrompt } from "../../src/lib/adaptation/prompt-builder";
import { heuristicJudge, overallScore } from "../../src/lib/evaluation/llm-judge";

const PROMPTS = [
  { q: "How do I add 1/2 and 1/3?", lang: "en" as const, context: "To add fractions with unlike denominators, find a common denominator, convert, then add the numerators." },
  { q: "ভগ্নাংশ কী?", lang: "bn" as const, context: "ভগ্নাংশ দিয়ে পূর্ণ কিছুর অংশ বোঝায়। লব ও হর।" },
];

async function main() {
  const env = process.env as Record<string, string | undefined>;
  const enabled = LOCAL_RUNTIME_PROVIDERS.filter((p) => p.isConfigured(env));
  if (enabled.length === 0) {
    console.log("No local runtime enabled. Set e.g. OLLAMA_ENABLED=true (see scripts/local-llm/README.md).");
    return;
  }
  const rows = [];
  for (const provider of enabled) {
    for (const p of PROMPTS) {
      const started = Date.now();
      try {
        const res = await provider.chat(
          { messages: [{ role: "system", content: `${buildTutorSystemPrompt({ classLevel: 6, language: p.lang })}\nContext: ${p.context}` }, { role: "user", content: p.q }], maxTokens: 300 },
          { env, fetch, timeoutMs: 120_000 },
        );
        const verdict = heuristicJudge({ question: p.q, answer: res.text, context: p.context, classLevel: 6 });
        rows.push({ runtime: provider.id, model: res.model, lang: p.lang, ms: Date.now() - started, outTokens: res.usage.outputTokens, judge: overallScore(verdict).toFixed(2) });
      } catch (error) {
        rows.push({ runtime: provider.id, model: "-", lang: p.lang, ms: Date.now() - started, outTokens: 0, judge: `error: ${(error as Error).message.slice(0, 60)}` });
      }
    }
  }
  console.table(rows);
}

void main();
