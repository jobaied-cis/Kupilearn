import { createHmac, timingSafeEqual } from "node:crypto";
import type { z } from "zod";

/**
 * Shared helpers for Kupi API route handlers: per-IP rate limiting, JSON body
 * parsing + Zod validation (request validation), and HMAC webhook signatures.
 */
const windows = new Map<string, number[]>();

export function rateLimited(request: Request, bucket: string, limitPerMinute = 30): boolean {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const list = (windows.get(key) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  windows.set(key, list);
  return list.length > limitPerMinute;
}

export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: Response.json({ error: "INVALID_JSON" }, { status: 400 }) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, response: Response.json({ error: "INVALID_REQUEST", detail: parsed.error.message }, { status: 400 }) };
  }
  return { ok: true, data: parsed.data };
}

export function signPayload(secret: string, payload: string): string {
  return `sha256=${createHmac("sha256", secret).update(payload).digest("hex")}`;
}

export function verifySignature(secret: string | undefined, payload: string, signature: string | null): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(signPayload(secret, payload));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
