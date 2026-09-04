/**
 * GET /api/family/adaptive/learners/:learnerId/digest — the weekly digest
 * projection (design_handoff_aivo_day_one_intelligence PARENT-DIGEST-05).
 *
 * WEB RENDER ONLY — this route feeds the in-app digest page; email delivery
 * is a separate, unclaimed capability. Sections are grounded in real
 * evidence; every dimension with none is listed EXPLICITLY in `missing`
 * (the design's partial-data section: "we say so rather than show zeros").
 *
 * Scope: authorize(progress:read) + assertCanReadLearner (F-15).
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import { readWeeklyDigest } from "@/server/services/adaptive-family/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    return ok(await readWeeklyDigest(db, auth.actor.tenantId, learnerId, new Date()));
  });
}
