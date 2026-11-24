/**
 * GET /api/homework/assignments/:assignmentId/items?learnerId=… — per-item
 * homework journey progress for one learner+assignment.
 *
 * The web-local half of the planned tutor-svc item-state ledger (Aivo
 * redesign W3 §5.9/§5.10; F-10 — a real local store serving the shared
 * @aivo/lesson-shell HomeworkItemProgress shape, never a fixture). Returns
 * ONLY rows real events created: an item with no row is simply absent and
 * the client derives "not_seen" — nothing is fabricated on read.
 *
 * C1: each row carries `checks`, the number of `checked` events recorded for
 * the item in the event ledger. A "done" row with no check on record is a
 * self-report, and the shared summary does not count it as tried.
 *
 * Scope: F-15 — a learner reads only their own progress; adults need
 * progress:read plus a guardian/caseload/tenant relationship
 * (assertCanReadLearner), exactly like /api/learner/lesson-runs/:learnerId.
 * Cross-learner access 404s so existence stays hidden.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { and, asc, eq, sql } from "drizzle-orm";
import { webHomeworkItemEvents, webHomeworkItemProgress } from "@/server/db/schema";
import { isHomeworkItemState, type HomeworkItemProgress } from "@aivo/lesson-shell/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ assignmentId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { assignmentId } = await params;
    const learnerId = new URL(req.url).searchParams.get("learnerId");
    if (!learnerId) return fail("VALIDATION", "learnerId is required", 400);
    const db = await getDb();

    if (auth.actor.role === "learner") {
      // F-15: own progress only; existence stays hidden.
      if (auth.actor.id !== learnerId) return fail("NOT_FOUND", "Learner not found", 404);
    } else if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("NOT_FOUND", "Learner not found", 404);
    }

    const rows = await db
      .select()
      .from(webHomeworkItemProgress)
      .where(
        and(
          eq(webHomeworkItemProgress.tenantId, auth.actor.tenantId),
          eq(webHomeworkItemProgress.learnerId, learnerId),
          eq(webHomeworkItemProgress.assignmentId, assignmentId),
        ),
      )
      .orderBy(asc(webHomeworkItemProgress.itemIndex));

    const checkRows = await db
      .select({ itemIndex: webHomeworkItemEvents.itemIndex, n: sql<number>`count(*)::int` })
      .from(webHomeworkItemEvents)
      .where(
        and(
          eq(webHomeworkItemEvents.tenantId, auth.actor.tenantId),
          eq(webHomeworkItemEvents.learnerId, learnerId),
          eq(webHomeworkItemEvents.assignmentId, assignmentId),
          eq(webHomeworkItemEvents.eventType, "checked"),
        ),
      )
      .groupBy(webHomeworkItemEvents.itemIndex);
    const checksByItem = new Map(checkRows.map((r) => [r.itemIndex, Number(r.n ?? 0)]));

    const items: HomeworkItemProgress[] = rows.map((row) => ({
      itemIndex: row.itemIndex,
      // Rows are only ever written through the reducer, so this guard is a
      // fail-closed read contract, not a data source.
      state: isHomeworkItemState(row.state) ? row.state : "not_seen",
      hintStep: row.hintStep,
      updatedAt: row.updatedAt.toISOString(),
      revision: row.revision,
      checks: checksByItem.get(row.itemIndex) ?? 0,
    }));
    const res = ok({ items });
    // Learner progress is per-account: never served from a shared cache.
    res.headers.set("Cache-Control", "no-store");
    return res;
  });
}
