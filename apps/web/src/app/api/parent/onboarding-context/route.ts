import { NextResponse } from "next/server";
import { authorize, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { buildOnboardingContext } from "@/server/services/family/onboarding-context";
import { refreshGuardianPlacement } from "@/server/services/family/canonical-placement-sync";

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
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    await refreshGuardianPlacement(db, auth.actor);
    return ok(await buildOnboardingContext(db, auth.actor));
  });
}
