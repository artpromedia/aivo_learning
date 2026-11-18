/**
 * POST /api/learn/plan/today/items/:itemId/start — record a plan-item start.
 *
 * Enforces G1 Discovery readiness before allowing graded tasks to activate,
 * updates the immutable G2 task occurrence (`web_adaptive_task_occurrences`),
 * and returns the occurrence identity alongside the append-only receipt.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import type { StoredPlanItem } from "@/server/services/adaptive-plan/composer";
import { resolveDiscoveryForToday } from "@/server/services/adaptive-plan/discoveryReadiness";
import {
  planOperationIsCurrent,
  replayPlanOperation,
  validPlanOperation,
} from "@/server/services/adaptive-plan/operations";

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
    const operation = {
      planId: body.planId,
      itemId,
      clientOpId: body.clientOpId,
      eventType: "started" as const,
    };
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

    const now = new Date();
    if (!(await planOperationIsCurrent(db, auth.actor, plan.id, now))) {
      return fail("STALE_PLAN", "The original learner day has ended", 409);
    }

    const items = plan.itemsJson as StoredPlanItem[];
    const targetItem = items.find((i) => i.id === itemId);
    if (!targetItem || targetItem.state === "completed" || targetItem.state === "unavailable") {
      return fail("STALE_PLAN", "That item is not on the current plan", 409);
    }

    // G1 readiness check: Discovery readiness controls what can launch.
    if (targetItem.sourceType !== "calm") {
      const [learner] = await db
        .select({ grade: s.learners.grade })
        .from(s.learners)
        .where(
          and(
            eq(s.learners.tenantId, auth.actor.tenantId),
            eq(s.learners.id, auth.actor.id),
          ),
        );
      const discovery = await resolveDiscoveryForToday(db, {
        tenantId: auth.actor.tenantId,
        learnerId: auth.actor.id,
        grade: learner?.grade ?? null,
        now,
      });
      if (targetItem.sourceType === "discovery") {
        if (!discovery.projection.launchAllowed) {
          return fail("DISCOVERY_NOT_READY", "Discovery cannot launch right now", 409);
        }
      } else if (!discovery.activeLearningPermitted) {
        return fail(
          "DISCOVERY_REQUIRED",
          "Finish Discovery before starting a placement-gated lesson",
          409,
        );
      }
    }

    const occurrenceId = targetItem.occurrenceId ?? null;
    if (occurrenceId && targetItem.sourceType !== "calm") {
      await db
        .update(s.webAdaptiveTaskOccurrences)
        .set({
          state: "in-progress",
          startedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(s.webAdaptiveTaskOccurrences.tenantId, auth.actor.tenantId),
            eq(s.webAdaptiveTaskOccurrences.id, occurrenceId),
            eq(s.webAdaptiveTaskOccurrences.learnerId, auth.actor.id),
          ),
        );
    }

    const inserted = await db
      .insert(s.webAdaptivePlanEvents)
      .values({
        tenantId: auth.actor.tenantId,
        planId: plan.id,
        learnerId: auth.actor.id,
        itemId,
        eventType: "started",
        payload: occurrenceId ? { occurrenceId } : {},
        clientOpId: body.clientOpId ?? null,
      })
      .onConflictDoNothing()
      .returning();
    const event = inserted[0];
    if (!event) {
      return (
        (await replayPlanOperation(db, auth.actor, operation)) ??
        fail("CONFLICT", "Could not record the command", 409)
      );
    }
    if (inserted.length > 0) {
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "plan_item_started",
        resource: `plan/${plan.id}/item/${itemId}`,
        subjectId: auth.actor.id,
        details: {
          eventId: event.id,
          ...(occurrenceId ? { occurrenceId } : {}),
        },
      });
    }
    return ok({
      receipt: {
        id: "OP-" + event.id,
        kind: "plan.item.start",
        actor: "learner",
        at: event.createdAt.toISOString(),
        ...(occurrenceId ? { occurrenceId } : {}),
      },
    });
  });
}
