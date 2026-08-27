/**
 * GET /api/learn/retention/checks/:checkId — one Keep-It-Fresh delayed
 * retrieval check (design_handoff_aivo_day_one_intelligence
 * LEARNER-RETENTION-03, backend dep 2, web-local self-contained topology).
 *
 * The wire shape NEVER carries correctness flags — the stored step's answer
 * key stays server-side and scoring happens in /respond (acceptance-matrix
 * negative test: hidden assessment help / answer leakage).
 *
 * Scope: learner self only (F-15); existence stays hidden (404 for any check
 * that is not this learner's).
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { checkDelayDays, toReviewCheckVM } from "@/server/services/adaptive-plan/composer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ checkId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Reviews are a learner surface", 403);
    }
    const { checkId } = await params;
    const db = await getDb();
    const [check] = await db
      .select()
      .from(s.webRetentionChecks)
      .where(
        and(
          eq(s.webRetentionChecks.tenantId, auth.actor.tenantId),
          eq(s.webRetentionChecks.id, checkId),
          eq(s.webRetentionChecks.learnerId, auth.actor.id),
        ),
      );
    if (!check) return fail("NOT_FOUND", "Review not found", 404);
    const delayDays = await checkDelayDays(db, check);
    return ok({
      state: "live",
      data: toReviewCheckVM(check, delayDays),
      asOf: new Date().toISOString(),
    });
  });
}
