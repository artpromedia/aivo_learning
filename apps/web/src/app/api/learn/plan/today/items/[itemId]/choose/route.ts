/**
 * POST /api/learn/plan/today/items/:itemId/choose — bounded learner choice.
 *
 * The learner picks WHICH equivalent next-step runs (order/context agency) —
 * never the curriculum target. The choice must be one of the stored
 * candidates for the item; the binding is applied on the next plan read and
 * the append-only event row doubles as the operation receipt.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import type { StoredPlanItem } from "@/server/services/adaptive-plan/composer";
import { planOperationIsCurrent, replayPlanOperation, validPlanOperation } from "@/server/services/adaptive-plan/operations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "The Today Plan is a learner surface", 403);
    }
    const { itemId } = await params;
    let body: { planId?: string; choiceId?: string; clientOpId?: string };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("VALIDATION", "Body must be JSON", 400);
    }
    if (!body || typeof body.planId !== "string" || typeof body.choiceId !== "string") {
      return fail("VALIDATION", "planId and choiceId are required", 400);
    }

    const operation = { planId: body.planId, itemId, clientOpId: body.clientOpId, eventType: "chosen" as const, choiceId: body.choiceId };
    if (!validPlanOperation(operation)) return fail("VALIDATION", "Invalid operation identity", 400);
    const db = await getDb();
    const [plan] = await db
      .select()
      .from(s.webAdaptiveDailyPlans)
      .where(
        and(
          eq(s.webAdaptiveDailyPlans.tenantId, auth.actor.tenantId),
          eq(s.webAdaptiveDailyPlans.id, body.planId),
          eq(s.webAdaptiveDailyPlans.learnerId, auth.actor.id),
        ),
      );
    if (!plan) return fail("STALE_PLAN", "That plan is no longer current", 409);
    const replay = await replayPlanOperation(db, auth.actor, operation);
    if (replay) return replay;
    if (!(await planOperationIsCurrent(db, auth.actor, plan.id))) return fail("STALE_PLAN", "The original learner day has ended", 409);
    const item = (plan.itemsJson as StoredPlanItem[]).find((i) => i.id === itemId);
    if (!item || item.state === "completed" || item.state === "unavailable") return fail("STALE_PLAN", "That item is not on the current plan", 409);
    if (item.sourceType !== "choice" || !(item.candidates ?? []).includes(body.choiceId)) {
      return fail("VALIDATION", "That choice is not one of the offered options", 400);
    }

    const inserted = await db
      .insert(s.webAdaptivePlanEvents)
      .values({
        tenantId: auth.actor.tenantId,
        planId: plan.id,
        learnerId: auth.actor.id,
        itemId,
        eventType: "chosen",
        payload: { choiceId: body.choiceId },
        clientOpId: body.clientOpId ?? null,
      })
      .onConflictDoNothing()
      .returning();
    const event = inserted[0];
    if (!event) return (await replayPlanOperation(db, auth.actor, operation)) ?? fail("CONFLICT", "Could not record the command", 409);
    if (inserted.length > 0) {
      // Hash-chained audit trail row for the ledger insert above; an
      // idempotent replay writes nothing and therefore audits nothing.
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "plan_item_chosen",
        resource: `plan/${plan.id}/item/${itemId}`,
        subjectId: auth.actor.id,
        details: { eventId: event.id, choiceId: body.choiceId },
      });
    }
    return ok({
      receipt: {
        id: "OP-" + event.id,
        kind: "plan.item.choose",
        actor: "learner",
        at: event.createdAt.toISOString(),
      },
    });
  });
}
