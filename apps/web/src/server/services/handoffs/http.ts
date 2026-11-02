import { NextResponse } from "next/server";
import { getActor, guard, fail, HttpDomainError } from "../../core/http";
import type { Actor } from "../../core/rbac";

/**
 * The hand-off gate: a signed-in teacher or therapist. Every hand-off route
 * calls it first, so the gate is visible at the route.
 */
export async function requireHandoffStaff(): Promise<{ actor: Actor } | { response: NextResponse }> {
  const actor = await getActor();
  if (!actor) return { response: fail("UNAUTHENTICATED", "Sign in required", 401) };
  if (actor.role !== "teacher" && actor.role !== "therapist") return { response: fail("FORBIDDEN", "Staff access required", 403) };
  return { actor };
}

/** Wraps a hand-off route: a store failure is a typed 503, never a 500. */
export function handoffRoute(fn: () => Promise<NextResponse>) {
  return guard(async () => {
    try { return await fn(); }
    catch (err) {
      if (err instanceof HttpDomainError) throw err;
      return fail("temporarily_unavailable", "Handoff confirmation unavailable", 503);
    }
  });
}
