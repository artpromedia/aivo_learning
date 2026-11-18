/**
 * POST /api/learn/retention/checks/:checkId/respond — transactional server-side
 * delayed retrieval scoring, audit, and replay ledger (G5).
 *
 * Transactional invariants:
 *   1. Out-of-range or malformed `choiceId` fails fast with 400 VALIDATION
 *      before writing any ledger or audit row.
 *   2. Locking (`SELECT ... FOR UPDATE`), replay-key verification scoped to
 *      `(tenantId, learnerId, checkId, clientOpId)` + normalized payload digest,
 *      scoring/schedule update, immutable `result_json` ledger insert, and
 *      hash-chained audit all execute inside ONE database transaction.
 *   3. Conflicting reuse of a `clientOpId` with a different `choiceId` rejects
 *      with 409 CONFLICT; exact retries replay the committed receipt + outcome.
 *   4. A crash between writes rolls back atomically so a subsequent retry succeeds.
 */
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import type { Step } from "@aivo/lesson-shell/server";
import type { ReviewOutcome, ReviewOutcomeVM } from "@aivo/adaptive-states";
import { TodayIdSchema } from "@aivo/tutor-surface-protocol";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import {
  isValidReviewChoiceId,
  nextSpacingDays,
  recordReviewResponse,
  supportBodyOf,
} from "@/server/services/adaptive-plan/composer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function computePayloadDigest(choiceId: string): string {
  return createHash("sha256")
    .update(JSON.stringify({ v: 1, choiceId }))
    .digest("hex");
}

export async function POST(req: Request, { params }: { params: Promise<{ checkId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Reviews are a learner surface", 403);
    }
    const { checkId } = await params;
    let body: { choiceId?: unknown; attempt?: unknown; clientOpId?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("VALIDATION", "Body must be JSON", 400);
    }
    if (!body || typeof body.choiceId !== "string" || body.choiceId.trim() === "") {
      return fail("VALIDATION", "choiceId is required", 400);
    }
    const choiceId = body.choiceId.trim();
    const clientOpId =
      body.clientOpId === undefined || body.clientOpId === null ? null : body.clientOpId;
    if (clientOpId !== null && (typeof clientOpId !== "string" || !TodayIdSchema.safeParse(clientOpId).success)) {
      return fail("VALIDATION", "Invalid clientOpId", 400);
    }

    const payloadDigest = computePayloadDigest(choiceId);
    const db = await getDb();
    const now = new Date();

    type TxResult =
      | { kind: "not_found" }
      | { kind: "invalid_choice" }
      | { kind: "conflict"; message: string }
      | {
          kind: "ok";
          eventId: string;
          eventAt: string;
          outcome: ReviewOutcomeVM;
        };

    const txOutcome: TxResult = await db.transaction(async (tx) => {
      const [check] = await tx
        .select()
        .from(s.webRetentionChecks)
        .where(
          and(
            eq(s.webRetentionChecks.tenantId, auth.actor.tenantId),
            eq(s.webRetentionChecks.id, checkId),
            eq(s.webRetentionChecks.learnerId, auth.actor.id),
          ),
        )
        .for("update");
      if (!check) return { kind: "not_found" };

      const step = check.stepJson as Step;

      // 1. Check replay ledger first (scoped to tenant + learner + check + clientOpId).
      if (clientOpId) {
        const [existingEvent] = await tx
          .select()
          .from(s.webRetentionEvents)
          .where(
            and(
              eq(s.webRetentionEvents.tenantId, auth.actor.tenantId),
              eq(s.webRetentionEvents.learnerId, auth.actor.id),
              eq(s.webRetentionEvents.checkId, check.id),
              eq(s.webRetentionEvents.clientOpId, clientOpId),
            ),
          );
        if (existingEvent) {
          const priorPayload = (existingEvent.payload ?? {}) as { choiceId?: string };
          const matchesDigest = existingEvent.payloadDigest
            ? existingEvent.payloadDigest === payloadDigest
            : priorPayload.choiceId === choiceId;
          if (!matchesDigest) {
            return {
              kind: "conflict",
              message: "Operation identity is already bound to a different response payload",
            };
          }
          const persistedResult = (existingEvent.resultJson ?? {}) as { outcome?: ReviewOutcomeVM };
          if (persistedResult.outcome) {
            return {
              kind: "ok",
              eventId: existingEvent.id,
              eventAt: existingEvent.createdAt.toISOString(),
              outcome: persistedResult.outcome,
            };
          }
          const fallbackOutcome = (check.outcome as ReviewOutcome | null) ?? "restored";
          return {
            kind: "ok",
            eventId: existingEvent.id,
            eventAt: existingEvent.createdAt.toISOString(),
            outcome: {
              outcome: fallbackOutcome,
              nextReviewDays: nextSpacingDays(fallbackOutcome, check.cycle),
              supportBody: supportBodyOf(step),
              attempt: Math.max(1, check.attemptCount),
            },
          };
        }
      }

      // 2. Validate choice index against the check's authored choices.
      if (!isValidReviewChoiceId(step, choiceId)) {
        return { kind: "invalid_choice" };
      }

      // 3. Score or read settled state atomically inside the lock.
      const settledOutcome = check.outcome as ReviewOutcome | null;
      const settled =
        check.attemptCount >= 2 || settledOutcome === "remembered" || settledOutcome === "almost";

      let outcomeVm: ReviewOutcomeVM;
      if (settled && settledOutcome) {
        outcomeVm = {
          outcome: settledOutcome,
          nextReviewDays: nextSpacingDays(settledOutcome, check.cycle),
          supportBody: supportBodyOf(step),
          attempt: check.attemptCount,
        };
      } else {
        const recorded = await recordReviewResponse(tx, check, choiceId, now);
        outcomeVm = recorded.outcome;
      }

      // 4. Persist immutable event + resultJson inside the same transaction.
      const [inserted] = await tx
        .insert(s.webRetentionEvents)
        .values({
          tenantId: auth.actor.tenantId,
          checkId: check.id,
          learnerId: auth.actor.id,
          eventType: "responded",
          payload: { choiceId, clientAttempt: typeof body.attempt === "number" ? body.attempt : null },
          payloadDigest,
          resultJson: { outcome: outcomeVm },
          clientOpId,
        })
        .returning();
      if (!inserted) {
        return { kind: "conflict", message: "Could not record the response" };
      }

      // 5. Append hash-chained audit inside the same transaction.
      await appendAudit(tx as unknown as typeof db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "retention_check_responded",
        resource: `retention-check/${check.id}`,
        subjectId: auth.actor.id,
        details: {
          eventId: inserted.id,
          attempt: outcomeVm.attempt,
          outcome: outcomeVm.outcome,
        },
      });

      return {
        kind: "ok",
        eventId: inserted.id,
        eventAt: inserted.createdAt.toISOString(),
        outcome: outcomeVm,
      };
    });

    if (txOutcome.kind === "not_found") {
      return fail("NOT_FOUND", "Review not found", 404);
    }
    if (txOutcome.kind === "invalid_choice") {
      return fail("VALIDATION", "choiceId is not a valid option for this review", 400);
    }
    if (txOutcome.kind === "conflict") {
      return fail("CONFLICT", txOutcome.message, 409);
    }

    return ok({
      receipt: {
        id: "OP-" + txOutcome.eventId,
        kind: "review.respond",
        actor: "learner",
        at: txOutcome.eventAt,
      },
      outcome: txOutcome.outcome,
    });
  });
}
