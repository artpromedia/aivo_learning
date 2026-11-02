import { NextResponse } from "next/server";
import { getActor, guard, fail } from "../../core/http";
import type { Actor } from "../../core/rbac";

export function handoffRoute(fn: (actor: Actor) => Promise<NextResponse>) {
  return guard(async () => {
    const actor = await getActor();
    if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
    if (actor.role !== "teacher" && actor.role !== "therapist") return fail("FORBIDDEN", "Staff access required", 403);
    try { return await fn(actor); }
    catch { return fail("temporarily_unavailable", "Handoff confirmation unavailable", 503); }
  });
}
