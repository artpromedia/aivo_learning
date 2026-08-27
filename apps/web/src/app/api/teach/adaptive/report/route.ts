/**
 * GET /api/teach/adaptive/report — TEACHER-REPORTS-07 core
 * (design_handoff_aivo_day_one_intelligence): per-learner rows that keep
 * activity (sessions completed), immediate success (lesson outcomes) and
 * delayed retention (remembered/almost/restored) SEPARATE, with an explicit
 * no-evidence state per dimension — "'Unknown' stays unknown — never rendered
 * as zero" (copy deck, Teacher).
 *
 * Deny-by-default: `progress:read` + teacher role; tenant + roster scoped
 * (see class-overview route).
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { readTeacherReport } from "@/server/services/adaptive-teacher/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "teacher") {
      return fail("FORBIDDEN", "The adaptive report is a teacher surface", 403);
    }
    const db = await getDb();
    const now = new Date();
    const report = await readTeacherReport(db, auth.actor, now);
    return ok({ state: "live", data: report, asOf: now.toISOString() });
  });
}
