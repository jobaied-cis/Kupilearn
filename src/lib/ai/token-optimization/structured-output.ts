import { z } from "zod";
import type { JsonSchemaSpec } from "../providers/types";

/**
 * Structured outputs / JSON mode.
 *
 * Zod schemas are the single source of truth: `toJsonSchemaSpec()` converts
 * them into the JSON Schema each provider enforces natively (Claude
 * `output_config.format`, OpenAI/Grok `response_format: json_schema`,
 * Gemini `responseJsonSchema`, Ollama `format`, JSON mode for the rest).
 * `parseStructured()` validates the reply and tolerates prose/code fences
 * around the JSON so a single malformed reply never crashes a lesson.
 * Structured outputs also cut tokens: no verbose "format your answer as…"
 * instructions and no retry round-trips for unparsable text.
 */
export function toJsonSchemaSpec(name: string, schema: z.ZodType): JsonSchemaSpec {
  const json = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
  delete json.$schema;
  return { name, schema: json };
}

export class StructuredOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StructuredOutputError";
  }
}

export function extractJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.search(/[[{]/);
    const end = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));
    if (start < 0 || end <= start) throw new StructuredOutputError("No JSON found in model output");
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      throw new StructuredOutputError("Model output contained malformed JSON");
    }
  }
}

export function parseStructured<T>(raw: string, schema: z.ZodType<T>): T {
  const result = schema.safeParse(extractJson(raw));
  if (!result.success) throw new StructuredOutputError(`Schema validation failed: ${result.error.message}`);
  return result.data;
}
