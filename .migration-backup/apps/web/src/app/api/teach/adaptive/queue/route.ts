/**
 * GET /api/teach/adaptive/queue — TEACHER-QUEUE-02 intervention queue
 * (design_handoff_aivo_day_one_intelligence, self-contained web topology).
 *
 * Every row is DERIVED at read time from real rows (retention checks, lesson
 * sessions) with deterministic urgency; evidence carries the underlying check
 * ids + freshest timestamp so it is deep-linkable, never asserted. Row status
 * folds in durable dismissals from the append-only plan-event ledger.
 *
 * Deny-by-default: `progress:read` + teacher role; tenant + roster scoped
 * (see class-overview route).
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { readTeacherQueue } from "@/server/services/adaptive-teacher/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "teacher") {
      return fail("FORBIDDEN", "The intervention queue is a teacher surface", 403);
    }
    const db = await getDb();
    const now = new Date();
    const queue = await readTeacherQueue(db, auth.actor, now);
    return ok({ state: "live", data: queue, asOf: now.toISOString() });
  });
}
