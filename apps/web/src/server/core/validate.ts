/**
 * Request-body validation (Phase 3, PROMPT 2). Centralizes input validation so every mutating route
 * fails closed on a malformed/unknown body with a structured 400 — no hand-rolled type-guards, no
 * trusting `as`. Built on zod (the same lib that freezes the output contracts).
 */
import type { z } from "zod";
import { NextResponse } from "next/server";
import { fail } from "./http";

/** Parse + validate a JSON request body against a schema, or return a 400 Result. */
export async function parseJson<T>(req: Request, schema: z.ZodSchema<T>): Promise<{ data: T } | NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail("BAD_JSON", "Request body must be valid JSON", 400);
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const msg = result.error.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; ");
    return fail("VALIDATION", msg, 400);
  }
  return { data: result.data };
}
