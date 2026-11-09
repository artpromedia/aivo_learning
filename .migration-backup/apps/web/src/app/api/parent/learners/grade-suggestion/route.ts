import { NextResponse } from "next/server";
import { suggestGrade } from "@aivo/grade-placement";
import { authorize, guard, ok } from "@/server/core/http";
import { gradeErrorResponse, locationFromBody } from "@/server/services/family/learner-onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/grade-suggestion — the grade a date of birth
 * selects, before anything is saved, so the add-learner form can show it.
 *
 * Body: `{ dateOfBirth: "YYYY-MM-DD", zipCode | zip | country | location }`.
 * Answer: the @aivo/grade-placement suggestion (the same rule the create and
 * identity-svc apply): `{ suggestedGrade, alternatives, confidence, reason?,
 * ageYears, ageBand, schoolYear, ruleVersion, cutoff: { jurisdiction, date,
 * source, reviewBy, districtMayVary } }`. Errors are typed 400s, never
 * retryable.
 *
 * A parent session is required (the create's own permission) and the
 * per-actor rate budget applies, like every parent route. No side effects:
 * nothing is stored, audited or logged, the date of birth least of all.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;

    const body = (await req.json().catch(() => null)) as
      | { dateOfBirth?: unknown; zipCode?: unknown; zip?: unknown; country?: unknown; location?: unknown }
      | null;
    const located = locationFromBody(body);
    if (!located.ok) return gradeErrorResponse(located.error);
    const result = suggestGrade({ dateOfBirth: body?.dateOfBirth as string, location: located.location });
    if (!result.ok) {
      return gradeErrorResponse(
        result.code === "INVALID_DATE_OF_BIRTH"
          ? { code: "INVALID_DATE_OF_BIRTH", detail: result.detail }
          : { code: "INVALID_LOCATION", detail: result.detail },
      );
    }

    const s = result.suggestion;
    return ok({
      suggestedGrade: s.suggestedGrade,
      alternatives: s.alternatives,
      confidence: s.confidence,
      ...(s.reason ? { reason: s.reason } : {}),
      ageYears: s.ageYears,
      ageBand: s.ageBand,
      schoolYear: s.schoolYear,
      ruleVersion: s.ruleVersion,
      cutoff: {
        jurisdiction: s.cutoff.jurisdiction,
        date: s.cutoff.date,
        source: s.cutoff.source,
        reviewBy: s.cutoff.reviewBy,
        // The state's source lets districts set their own cutoff: the
        // create asks the parent once to confirm (needsGradeConfirmation).
        districtMayVary: s.cutoff.districtMayVary,
      },
    });
  });
}
