/**
 * Exports the NCTB catalog (src/lib/nctb/catalog.ts) to
 * data/curriculum/nctb-catalog.json so the Python MCP servers
 * (kupi-learning-session-mcp, kupi-assessment-mcp), the Python agents and the
 * data platform share one curriculum source of truth.
 *   npm run export:curriculum
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { NCTB_CATALOG } from "../../src/lib/nctb/catalog";
import { CLASS6_MATH } from "../../src/lib/nctb/math-book";

mkdirSync("data/curriculum", { recursive: true });
writeFileSync(
  "data/curriculum/nctb-catalog.json",
  JSON.stringify({ generatedFrom: "src/lib/nctb/catalog.ts", classes: NCTB_CATALOG, class6MathBook: CLASS6_MATH }, null, 2),
);
console.log(`exported ${NCTB_CATALOG.length} classes`);
