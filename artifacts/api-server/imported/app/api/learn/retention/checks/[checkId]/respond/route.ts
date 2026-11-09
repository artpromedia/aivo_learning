/**
 * POST /api/learn/retention/checks/:checkId/respond — score one delayed
 * retrieval response SERVER-SIDE against the stored check step.
 *
 * Outcome vocabulary is learner-safe, never pass/fail:
 *   attempt 1 correct → remembered · supported retry correct → almost ·
 *   otherwise → restored (support restored, shorter spacing).
 *
 * Idempotency: the append-only web_retention_events ledger is written FIRST
 * with the client op id; a replayed submit returns the original receipt and
 * the deterministic outcome instead of scoring twice (Day-One acceptance:
 * the same event cannot update state twice). Attempts are capped at 2 — a
 * third submit answers the recorded outcome, it never re-scores.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import type { Step } from "@aivo/lesson-shell/server";
import type { ReviewOutcome } from "@aivo/adaptive-states";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import {
  nextSpacingDays,
  recordReviewResponse,
  supportBodyOf,
} from "@/server/services/adaptive-plan/composer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ checkId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Reviews are a learner surface", 403);
    }
    const { checkId } = await params;
    let body: { choiceId?: string; attempt?: number; clientOpId?: string };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("VALIDATION", "Body must be JSON", 400);
    }
    if (!body.choiceId) return fail("VALIDATION", "choiceId is required", 400);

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

    const step = check.stepJson as Step;
    const settledOutcome = check.outcome as ReviewOutcome | null;
    const settled =
      check.attemptCount >= 2 || settledOutcome === "remembered" || settledOutcome === "almost";

    // Idempotency ledger first — a replayed clientOpId returns the original
    // receipt with the recorded outcome instead of scoring again.
    const inserted = await db
      .insert(s.webRetentionEvents)
      .values({
        tenantId: auth.actor.tenantId,
        checkId: check.id,
        learnerId: auth.actor.id,
        eventType: "responded",
        payload: { choiceId: body.choiceId, clientAttempt: body.attempt ?? null },
        clientOpId: body.clientOpId ?? null,
      })
      .onConflictDoNothing()
      .returning();
    const replayed = inserted.length === 0;
    const event =
      inserted[0] ??
      (
        await db
          .select()
          .from(s.webRetentionEvents)
          .where(
            and(
              eq(s.webRetentionEvents.tenantId, auth.actor.tenantId),
              eq(s.webRetentionEvents.clientOpId, body.clientOpId ?? ""),
            ),
          )
      )[0];
    if (!event) return fail("CONFLICT", "Could not record the response", 409);

    if (!replayed) {
      // Hash-chained audit trail row for the durable mutation just written
      // (the ledger insert above). Replays write nothing, so they audit
      // nothing — one mutation, one audit event.
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "retention_check_responded",
        resource: `retention-check/${check.id}`,
        subjectId: auth.actor.id,
        details: { eventId: event.id, choiceId: body.choiceId },
      });
    }

    if (replayed || settled) {
      // Deterministic re-read: the recorded outcome, never a second scoring.
      const outcome = settledOutcome;
      if (!outcome) return fail("CONFLICT", "Response is already in flight", 409);
      return ok({
        receipt: {
          id: "OP-" + event.id,
          kind: "review.respond",
          actor: "learner",
          at: event.createdAt.toISOString(),
        },
        outcome: {
          outcome,
          nextReviewDays: nextSpacingDays(outcome, check.cycle),
          supportBody: supportBodyOf(step),
          attempt: check.attemptCount,
        },
      });
    }

    const result = await recordReviewResponse(db, check, body.choiceId, new Date());
    return ok({
      receipt: {
        id: "OP-" + event.id,
        kind: "review.respond",
        actor: "learner",
        at: event.createdAt.toISOString(),
      },
      outcome: result.outcome,
    });
  });
}
