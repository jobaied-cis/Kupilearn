import { expect, test } from "@playwright/test";

test("/docs shows the live system dashboard and feature map", async ({ page }) => {
  await page.goto("/docs");
  await expect(page.getByRole("heading", { name: "Live system dashboard" })).toBeVisible();
  // The live panel fetches /api/system/status; the first dev-server request compiles that route.
  await expect(page.getByText("MCP servers / tools")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("kupi-curriculum-mcp").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Feature → code map" })).toBeVisible();
});

test("RAG playground answers with curriculum sources", async ({ page }) => {
  await page.goto("/docs");
  await page.getByRole("button", { name: "Ask Kupi" }).click();
  await expect(page.getByText(/Class 6 > Mathematics/).first()).toBeVisible({ timeout: 30_000 });
});

test("/analytics renders all four chart libraries", async ({ page }) => {
  await page.goto("/analytics");
  for (const lib of ["Recharts", "Chart.js", "Apache ECharts", "Observable Plot"]) {
    await expect(page.getByText(lib, { exact: true })).toBeVisible();
  }
});
