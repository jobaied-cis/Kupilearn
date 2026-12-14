/**
 * Generates FEATURES.md from src/lib/platform/feature-registry.ts (the same
 * registry rendered live at /docs), so the document never drifts from code.
 *   npm run docs:features
 */
import { writeFileSync } from "node:fs";
import { FEATURE_SECTIONS, featureCounts } from "../../src/lib/platform/feature-registry";

export function renderFeaturesMarkdown(): string {
  const c = featureCounts();
  const lines = [
    "# Kupi — feature → code map",
    "",
    "Every capability listed in the Kupi feature submission, mapped to the files that implement it.",
    "Generated from `src/lib/platform/feature-registry.ts` (`npm run docs:features`); the same map is rendered live at `/docs`.",
    "",
    `**${c.total} features** — ${c.implemented} implemented (working code with automated tests) · ${c.integrated} integrated (code/configuration for an external tool or service, active when that service or its API key is available) · ${c.process} development-process artifacts.`,
    "",
    "Verify: `npm test` · `npm run test:python` · `npm run mcp:smoke` · `npm run eval` · `npm run typecheck`.",
    "",
  ];
  for (const s of FEATURE_SECTIONS) {
    lines.push(`## ${s.title}`, "", "| Feature | Status | Implementation |", "|---|---|---|");
    for (const e of s.entries) {
      const files = e.files.map((f) => `[\`${f}\`](${f.replace(/ /g, "%20")})`).join("<br>");
      lines.push(`| ${e.name}${e.note ? `<br><sub>${e.note}</sub>` : ""} | ${e.status} | ${files} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

if (process.argv[1]?.includes("generate-features-md")) {
  writeFileSync("FEATURES.md", renderFeaturesMarkdown());
  console.log("FEATURES.md written");
}
