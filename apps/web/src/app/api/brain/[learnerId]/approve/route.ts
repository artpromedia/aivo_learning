import { authorize, fail, failTyped, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { approveBrainClone, BrainDecisionConflict } from "@/server/services/brain/clone";
import { CanonicalProfileUnavailableError } from "@/server/services/brain/profileRevision";
import { CanonicalBrainWriteError } from "@/server/services/brain/canonicalWrites";
import { readParentBrainDecision } from "@/lib/brain-clone/parent-decision";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "parent") return fail("FORBIDDEN", "Parent access required", 403);
    const decision = readParentBrainDecision(await req.json().catch(() => null));
    if (!decision) return fail("INVALID_BRAIN_DECISION", "Review the current profile and submit a decision", 400);
    const db = await getDb();
    const { learnerId } = await params;
    try {
      return ok(await approveBrainClone(db, auth.actor, learnerId, decision));
    } catch (err) {
      if (err instanceof BrainDecisionConflict && err.message === "active_guardian_consent_required" ||
          err instanceof CanonicalBrainWriteError && err.reason === "active_guardian_consent_required") {
        return fail("GUARDIAN_CONSENT_REQUIRED", "Guardian consent is required before approval", 409);
      }
      if (err instanceof BrainDecisionConflict || err instanceof Error && err.message === "brain_clone_not_built") {
        return fail("BRAIN_REVIEW_CHANGED", "Reload the brain profile before deciding again", 409);
      }
      if (err instanceof Error && err.message === "forbidden") return fail("FORBIDDEN", "No access to this learner", 403);
      if (err instanceof CanonicalBrainWriteError) {
        if (err.status === 401 || err.status === 403) return fail("FORBIDDEN", "No access to this learner", 403);
        if (err.status && err.status >= 400 && err.status < 500) {
          return fail("BRAIN_REVIEW_CHANGED", "Reload the brain profile before deciding again", 409);
        }
        return failTyped("BRAIN_DECISION_UNAVAILABLE", "Retry the same brain decision to confirm it", 503, {
          retryable: true, action: "retry_same_decision",
        });
      }
      // Typed preparing state (WS6): production cannot reach the canonical
      // profile store, so the approval is REFUSED and the teach gate stays
      // closed — never approved against unknown or legacy-local state. The
      // same retry succeeds once the store answers.
      if (err instanceof CanonicalProfileUnavailableError) {
        return NextResponse.json(
          {
            error: "canonical_profile_unavailable",
            state: "preparing",
            reason: err.reason,
            retryable: true,
            ref: "AIVO-BR-CANON-503",
          },
          { status: 503 },
        );
      }
      throw err;
    }
  });
}
