import { NextResponse } from "next/server";
import { getTutorShell } from "@aivo/lesson-shell/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { reviewedSkills } from "@/server/services/adaptive-plan/reviewed-skills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const params = new URL(req.url).searchParams;
    const learnerId = params.get("learnerId");
    const tutorSlug = params.get("tutor") ?? "";
    if (auth.actor.role !== "learner" || learnerId !== auth.actor.id) return fail("NOT_FOUND", "Skill reviews not found", 404);
    if (!getTutorShell(tutorSlug)) return fail("NOT_FOUND", "Tutor not found", 404);
    const db = await getDb();
    return ok(await reviewedSkills(db, { tenantId: auth.actor.tenantId, learnerId, tutorSlug }));
  });
}
