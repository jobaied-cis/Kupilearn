import { expect, test } from "@playwright/test";

test("RAG API grounds answers and refuses off-curriculum questions", async ({ request }) => {
  const ok = await request.post("/api/rag/ask", { data: { question: "How do I add fractions with unlike denominators?", classLevel: 6 } });
  expect(ok.ok()).toBeTruthy();
  expect((await ok.json()).grounded).toBe(true);
  const off = await request.post("/api/rag/ask", { data: { question: "Who won the 2030 football world cup?", classLevel: 6 } });
  expect((await off.json()).grounded).toBe(false);
});

test("MCP over Streamable HTTP rejects unauthenticated clients", async ({ request }) => {
  const res = await request.post("/api/mcp/curriculum", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  expect(res.status()).toBe(401);
});

test("automation webhook rejects unsigned events", async ({ request }) => {
  const res = await request.post("/api/webhooks/automation", { data: { event: "analytics.snapshot", source: "manual" } });
  expect(res.status()).toBe(401);
});
