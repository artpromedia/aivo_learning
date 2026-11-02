import { NextResponse } from "next/server";
import { getActor, guard, fail } from "../../core/http";
import type { Actor } from "../../core/rbac";

export async function authorizeHandoffStaff(): Promise<{ actor: Actor } | NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
  if (actor.role !== "teacher" && actor.role !== "therapist") return fail("FORBIDDEN", "Staff access required", 403);
  return { actor };
}

export function handoffRoute(fn: () => Promise<NextResponse>) {
  return guard(async () => {
    try { return await fn(); }
    catch { return fail("temporarily_unavailable", "Handoff confirmation unavailable", 503); }
  });
}
