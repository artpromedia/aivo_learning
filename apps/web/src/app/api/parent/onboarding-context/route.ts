import { NextResponse } from "next/server";
import { authorize, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { buildOnboardingContext } from "@/server/services/family/onboarding-context";
import { canonicalGradeSourcesOf, refreshGuardianPlacement } from "@/server/services/family/canonical-placement-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/onboarding-context — what this parent already gave during
 * onboarding (ZIP or country, the state it resolves to, the district or
 * school picked, the schooling mode, and per learner the grade, grade
 * source, the two `needs*` flags and the communication and response modes),
 * so later forms prefill instead of asking twice. Scoped to the signed-in
 * guardian's own learners. Never carries a date of birth: only
 * `needsDateOfBirth`. See services/family/onboarding-context.ts.
 *
 * The per-learner grade, grade source and `needs*` flags are read from this
 * guardian's local learner rows, which edits never write (they go to
 * identity-svc). The rows are brought up to date from the canonical record
 * first, as the roster does, so child settings sees the grade source of the
 * last save. Fail-soft: with no canonical answer the rows are read as they are.
 * A write that changes a row appends one `learner_mirror_synced` audit event
 * for it; a read that changes nothing appends none (O31).
 *
 * `canonicalGradeSources` names the recorded grade source of each of this
 * guardian's own learners exactly as identity-svc answered it on THIS
 * request, by learner id, including learners that have no local row (known
 * only to family-svc). Child settings needs it to tell a parent's explicit
 * override from any other grade before a new date of birth may move the
 * grade, and takes it only from here: a row's `gradeSource` can be stale.
 * Without an entry the source is not known and the grade is kept. Absent
 * when identity-svc gave no canonical answer.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const canonical = await refreshGuardianPlacement(db, auth.actor, { auditVia: "onboarding_context" });
    const context = await buildOnboardingContext(db, auth.actor);
    const canonicalGradeSources = canonicalGradeSourcesOf(canonical);
    return ok(canonicalGradeSources ? { ...context, canonicalGradeSources } : context);
  });
}
