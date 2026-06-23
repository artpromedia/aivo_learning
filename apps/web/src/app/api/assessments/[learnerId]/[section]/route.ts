import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { canAssess, saveSection } from "@/server/services/assessment/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/assessments/:learnerId/:section — save one section's answers for the
 * signed-in role. Same instrument, same store, role-tagged — so parent, teacher,
 * caregiver, and therapist contributions are comparable. `canAssess` enforces the
 * caller's role + relationship to the learner.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ learnerId: string; section: string }> },
) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, section } = await params;

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return fail("INVALID_BODY", "Expected a section answer object", 400);

    const db = await getDb();
    if (!(await canAssess(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "You can’t provide an assessment for this learner.", 403);
    }
    await saveSection(db, auth.actor, learnerId, section, body);
    return ok({ saved: true });
  });
}
