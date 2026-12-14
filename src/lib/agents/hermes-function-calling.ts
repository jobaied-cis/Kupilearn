/**
 * Hermes (Nous Research) function-calling format.
 *
 * Hermes-2/3 models served locally (Ollama `hermes3`, vLLM, llama.cpp) use a
 * prompt-level tool protocol instead of a native `tools` API:
 *   system:    <tools> [JSON tool signatures] </tools>
 *   assistant: <tool_call>{"name": "...", "arguments": {...}}</tool_call>
 *   tool:      <tool_response>{...}</tool_response>
 * This module renders tool signatures into that system prompt and parses
 * tool calls out of model text, so Kupi's agents can use tools with local
 * open-weight models too (see python ai-agents/kupi_agents/hermes_agent.py).
 */
export interface HermesToolSignature {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface HermesToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export function hermesSystemPrompt(tools: HermesToolSignature[], persona: string): string {
  const signatures = tools.map((t) => JSON.stringify({ type: "function", function: t })).join("\n");
  return [
    persona,
    "You are a function calling AI model. You are provided with function signatures within <tools></tools> XML tags.",
    "You may call one or more functions to assist with the user query. Don't make assumptions about what values to plug into functions.",
    `<tools>\n${signatures}\n</tools>`,
    'For each function call return a json object with function name and arguments within <tool_call></tool_call> XML tags:\n<tool_call>\n{"name": <function-name>, "arguments": <args-dict>}\n</tool_call>',
  ].join("\n");
}

export function parseHermesToolCalls(text: string): { calls: HermesToolCall[]; content: string } {
  const calls: HermesToolCall[] = [];
  const re = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g;
  for (const match of text.matchAll(re)) {
    try {
      const parsed = JSON.parse(match[1] as string) as { name?: unknown; arguments?: unknown };
      if (typeof parsed.name === "string") {
        calls.push({ name: parsed.name, arguments: (parsed.arguments as Record<string, unknown>) ?? {} });
      }
    } catch {
      // malformed call: ignored, the agent loop asks the model to retry
    }
  }
  return { calls, content: text.replace(re, "").trim() };
}

export function hermesToolResponse(name: string, result: unknown): string {
  return `<tool_response>\n${JSON.stringify({ name, content: result })}\n</tool_response>`;
}
