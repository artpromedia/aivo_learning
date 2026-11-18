/**
 * GET /api/learn/retention/checks/:checkId — one Keep-It-Fresh delayed
 * retrieval check (G5).
 *
 * Supports both learner self and authorized adults (guardian / caseload /
 * tenant admin via assertCanReadLearner; cross-learner/unauthorized calls 404
 * so existence stays hidden).
 *
 * The wire shape NEVER carries correctness flags (`correct` stays server-side
 * only). Includes review metadata (`formId`, `contentVersion`, `evidenceMode`,
 * `initialChoiceId`, `assistanceUsed`, `retryChoiceId`, and authored
 * `explanation` once answered) without leaking any future form's answer key.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { checkDelayDays, toReviewCheckHistoryVM } from "@/server/services/adaptive-plan/composer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ checkId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;

    const { checkId } = await params;
    const db = await getDb();
    const [check] = await db
      .select()
      .from(s.webRetentionChecks)
      .where(
        and(
          eq(s.webRetentionChecks.tenantId, auth.actor.tenantId),
          eq(s.webRetentionChecks.id, checkId),
        ),
      );
    if (!check) return fail("NOT_FOUND", "Review not found", 404);

    if (auth.actor.role === "learner") {
      if (auth.actor.id !== check.learnerId) {
        return fail("NOT_FOUND", "Review not found", 404);
      }
    } else if (!(await assertCanReadLearner(db, auth.actor, check.learnerId))) {
      return fail("NOT_FOUND", "Review not found", 404);
    }

    // Look up whether a subsequent cycle form has already been spawned and is due (ID only, never its answer key).
    const [nextCheck] = await db
      .select({
        id: s.webRetentionChecks.id,
        scheduledFor: s.webRetentionChecks.scheduledFor,
        outcome: s.webRetentionChecks.outcome,
      })
      .from(s.webRetentionChecks)
      .where(
        and(
          eq(s.webRetentionChecks.tenantId, check.tenantId),
          eq(s.webRetentionChecks.sessionId, check.sessionId),
          eq(s.webRetentionChecks.cycle, check.cycle + 1),
        ),
      )
      .limit(1);

    const now = new Date();
    const delayDays = await checkDelayDays(db, check);
    const historyVm = toReviewCheckHistoryVM(check, delayDays);
    const retryCheckId =
      nextCheck && nextCheck.outcome == null && nextCheck.scheduledFor <= now
        ? nextCheck.id
        : null;

    const res = ok({
      state: "live",
      data: {
        ...historyVm,
        retryCheckId,
      },
      asOf: now.toISOString(),
    });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  });
}
