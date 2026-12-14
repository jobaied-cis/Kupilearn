import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderFeaturesMarkdown } from "../../../scripts/docs/generate-features-md";
import { FEATURE_SECTIONS } from "./feature-registry";

const root = path.resolve(__dirname, "../../..");

describe("feature registry", () => {
  it("every referenced implementation file exists", () => {
    const missing = FEATURE_SECTIONS.flatMap((s) => s.entries.flatMap((e) => e.files)).filter((f) => !existsSync(path.join(root, f)));
    expect(missing).toEqual([]);
  });

  it("FEATURES.md is up to date with the registry", () => {
    expect(readFileSync(path.join(root, "FEATURES.md"), "utf8")).toBe(renderFeaturesMarkdown());
  });
});
