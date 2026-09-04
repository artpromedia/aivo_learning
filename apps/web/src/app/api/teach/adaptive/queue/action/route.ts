/**
 * POST /api/teach/adaptive/queue/action — TEACHER-QUEUE-02 row actions.
 *
 * Strict honesty contract (doc 03 workflow rules; the platform action ledger
 * is a KNOWN OPEN dependency):
 *
 *   · dismiss — recorded as an append-only event in the EXISTING
 *     web_adaptive_plan_events ledger, anchored to the learner's most recent
 *     REAL plan row. Succeeds with a durable operation receipt ONLY when that
 *     record was really written; when the learner has no plan row yet the
 *     response is a typed `unavailable` outcome — nothing pretends to save.
 *   · approve — ALWAYS a typed `unavailable` outcome: nothing real executes a
 *     proposed action yet, so an approval receipt would be fake. The UI
 *     renders the designed honest-unavailable state instead of success.
 *
 * Idempotency: (tenant, clientOpId) unique in the ledger — a replayed dismiss
 * returns the original receipt.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { recordQueueDismiss } from "@/server/services/adaptive-teacher/projection";
import type { QueueActionRequest, QueueRowType } from "@/server/services/adaptive-teacher/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROW_TYPES: QueueRowType[] = [
  "review-overdue",
  "fragile-retention",
  "stale-evidence",
  "support-effective",
];

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "teacher") {
      return fail("FORBIDDEN", "Queue actions are a teacher surface", 403);
    }
    let body: QueueActionRequest;
    try {
      body = (await req.json()) as QueueActionRequest;
    } catch {
      return fail("VALIDATION", "Body must be JSON", 400);
    }
    if (body.action !== "dismiss" && body.action !== "approve") {
      return fail("VALIDATION", "action must be 'dismiss' or 'approve'", 400);
    }

    if (body.action === "approve") {
      // Honest not-yet-available: no durable executor exists for approvals.
      return ok({
        outcome: { recorded: false, state: "unavailable", reason: "platform-action-ledger" },
      });
    }

    if (!body.rowId || !body.learnerId || !ROW_TYPES.includes(body.rowType)) {
      return fail("VALIDATION", "rowId, learnerId and a valid rowType are required", 400);
    }
    const reason = (body.reason ?? "").trim();
    if (!reason) return fail("VALIDATION", "A dismissal reason is required", 400);

    const db = await getDb();
    const outcome = await recordQueueDismiss(db, auth.actor, {
      rowId: body.rowId,
      learnerId: body.learnerId,
      rowType: body.rowType,
      reason,
      clientOpId: body.clientOpId ?? null,
    });
    if (outcome === "forbidden") {
      return fail("FORBIDDEN", "Learner is not on your connected roster", 403);
    }
    if (outcome.recorded) {
      // Hash-chained audit trail row for the durable dismissal just written
      // to the plan-events ledger. The typed-unavailable outcome persisted
      // nothing, so it audits nothing.
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "teacher_queue_row_dismissed",
        resource: `teach/adaptive/queue/${body.rowId}`,
        subjectId: body.learnerId,
        details: { rowType: body.rowType, receiptId: outcome.receipt.id },
      });
    }
    return ok({ outcome });
  });
}
