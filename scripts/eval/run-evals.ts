/**
 * Evaluation runner: regression set → RAG pipeline → RAGAS-style metrics +
 * LLM-as-judge (or the deterministic judge when no judge model is configured).
 * Writes eval-results/latest.json and fails (exit 1) below quality thresholds.
 *   npm run eval
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { runRegressionSuite } from "../../src/lib/evaluation/regression-set";

const THRESHOLDS = { contextRecall: 0.85, faithfulness: 0.5, judgeOverall: 3 };

async function main() {
  process.env.KUPI_LOG_SILENT = "true";
  const report = await runRegressionSuite();
  mkdirSync("eval-results", { recursive: true });
  writeFileSync("eval-results/latest.json", JSON.stringify({ at: new Date().toISOString(), thresholds: THRESHOLDS, ...report }, null, 2));
  console.table(report.cases.map((c) => ({ case: c.id, precision: c.contextPrecision.toFixed(2), recall: c.contextRecall.toFixed(2), faithfulness: c.faithfulness.toFixed(2), judge: c.judge, overall: c.judgeOverall.toFixed(2) })));
  console.log("summary", report.summary);
  const failed = Object.entries(THRESHOLDS).filter(([k, min]) => report.summary[k as keyof typeof report.summary] < min);
  if (failed.length) {
    console.error("Below threshold:", failed.map(([k]) => k).join(", "));
    process.exitCode = 1;
  }
}

void main();
