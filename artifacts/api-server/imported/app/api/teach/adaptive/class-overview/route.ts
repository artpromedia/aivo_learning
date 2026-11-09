/**
 * GET /api/teach/adaptive/class-overview — TEACHER-CLASS-01 attention strip
 * (design_handoff_aivo_day_one_intelligence, self-contained web topology).
 *
 * Deny-by-default: `progress:read` + teacher role only. Tenant scope comes
 * from the verified actor; the learner set comes from the SAME roster seam
 * every staff surface uses (readableLearnerIds → ACCEPTED learner_teachers
 * links) — a teacher can never read beyond their caseload. Answers the house
 * Result envelope whose data is an adaptive SourceEnvelope, exactly like
 * /api/learn/plan/today.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { readClassOverview } from "@/server/services/adaptive-teacher/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "teacher") {
      return fail("FORBIDDEN", "The adaptive class overview is a teacher surface", 403);
    }
    const db = await getDb();
    const now = new Date();
    const strip = await readClassOverview(db, auth.actor, now);
    return ok({ state: "live", data: strip, asOf: now.toISOString() });
  });
}
