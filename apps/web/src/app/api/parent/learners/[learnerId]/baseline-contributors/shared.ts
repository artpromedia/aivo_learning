/**
 * Shared plumbing for the baseline-contributor composition routes.
 *
 * Every route: authenticates the PARENT session, verifies the parent owns the
 * learner (local roster or canonical family-svc grants — fail closed), and
 * builds the saga context (both upstream base URLs + the parent's identity
 * token, so upstream parent-owner authorization stays authoritative).
 */
import { NextResponse } from "next/server";
import { authorize, fail } from "@/server/core/http";
import type { Actor } from "@/server/core/rbac";
import { resolveParentLearnerAccess } from "@/server/services/family/access";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";
import type { CompositeResult, SagaContext } from "@/server/services/assessment/baselineContributors";

export async function requireParentSagaContext(
  learnerId: string,
  /** The request's correlation id (core/http guard), carried into the saga's diagnostic line. */
  correlationId?: string,
): Promise<{ ctx: SagaContext; actor: Actor } | NextResponse> {
  const auth = await authorize("brain:write");
  if (auth instanceof NextResponse) return auth;
  if (auth.actor.role !== "parent") {
    return fail("FORBIDDEN", "Only the learner’s parent can manage baseline contributors.", 403);
  }
  const access = await resolveParentLearnerAccess(auth.actor, learnerId);
  if (!access.allowed) return fail("NOT_FOUND", "Learner not found", 404);

  const familyBase = serviceBaseUrl("family");
  const assessmentBase = serviceBaseUrl("assessment");
  if (!familyBase || !assessmentBase) {
    return fail(
      "SERVICE_UNCONFIGURED",
      "Care-team baseline requirements need the family and assessment services, which are not configured in this deployment.",
      503,
    );
  }
  const session = await getServiceSession();
  const token = session ? (session.accessToken ?? (await mintServiceToken(session))) : null;
  if (!token) {
    return fail("TOKEN_UNAVAILABLE", "Could not establish your identity with the platform services.", 503);
  }
  return { ctx: { familyBase, assessmentBase, token, ...(correlationId ? { correlationId } : {}) }, actor: auth.actor };
}

/** Honest composite → HTTP: 200 when complete, 207 when a leg failed (partial). */
export function compositeResponse(result: CompositeResult): NextResponse {
  return NextResponse.json(
    { status: "success", data: result },
    { status: result.partial ? 207 : 200 },
  );
}

/** Optional client-supplied idempotency key (stable retries across requests). */
export function clientIdempotencyKey(req: Request): string | undefined {
  const key = req.headers.get("x-idempotency-key");
  return key && key.trim() ? key.trim().slice(0, 120) : undefined;
}
