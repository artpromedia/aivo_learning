/**
 * POST /api/learn/plan/today/items/:itemId/start — record a plan-item start.
 *
 * Append-only event with client-op idempotency; the event row id IS the
 * operation receipt the learner UI renders. Validates the item against the
 * exact stored plan the learner saw; a mismatched plan id answers 409 so a
 * stale client refetches instead of acting on yesterday's plan.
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
    let body: { planId?: string; clientOpId?: string };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("VALIDATION", "Body must be JSON", 400);
    }
    if (!body || typeof body.planId !== "string") return fail("VALIDATION", "planId is required", 400);
    const operation = { planId: body.planId, itemId, clientOpId: body.clientOpId, eventType: "started" as const };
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
    const items = plan.itemsJson as StoredPlanItem[];
    if (!items.some((i) => i.id === itemId && i.state !== "completed" && i.state !== "unavailable")) {
      return fail("STALE_PLAN", "That item is not on the current plan", 409);
    }

    const inserted = await db
      .insert(s.webAdaptivePlanEvents)
      .values({
        tenantId: auth.actor.tenantId,
        planId: plan.id,
        learnerId: auth.actor.id,
        itemId,
        eventType: "started",
        payload: {},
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
        action: "plan_item_started",
        resource: `plan/${plan.id}/item/${itemId}`,
        subjectId: auth.actor.id,
        details: { eventId: event.id },
      });
    }
    return ok({
      receipt: {
        id: "OP-" + event.id,
        kind: "plan.item.start",
        actor: "learner",
        at: event.createdAt.toISOString(),
      },
    });
  });
}
