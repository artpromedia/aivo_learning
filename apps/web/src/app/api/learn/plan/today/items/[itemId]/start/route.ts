/**
 * POST /api/learn/plan/today/items/:itemId/start — record a plan-item start.
 *
 * Enforces G1 Discovery readiness before allowing graded tasks to activate,
 * updates the immutable G2 task occurrence (`web_adaptive_task_occurrences`),
 * and returns the occurrence identity alongside the append-only receipt.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { deriveTaskActivationCommandId } from "@aivo/tutor-surface-protocol";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { serviceBaseUrl } from "@/lib/services/registry";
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
    let body: { planId?: string; clientOpId?: string; taskOccurrenceId?: string };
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
    if (body.taskOccurrenceId !== undefined) {
      if (!occurrenceId || body.taskOccurrenceId !== occurrenceId ||
          body.clientOpId !== deriveTaskActivationCommandId({ tenantId: auth.actor.tenantId, learnerId: auth.actor.id, occurrenceId })) {
        return fail("STALE_PLAN", "That task has changed. Go back to Today and choose it again.", 409);
      }
      const [occ] = await db.select().from(s.webAdaptiveTaskOccurrences).where(and(
        eq(s.webAdaptiveTaskOccurrences.id, occurrenceId),
        eq(s.webAdaptiveTaskOccurrences.tenantId, auth.actor.tenantId),
        eq(s.webAdaptiveTaskOccurrences.learnerId, auth.actor.id),
        eq(s.webAdaptiveTaskOccurrences.planId, plan.id),
      )).limit(1);
      if (!occ || (occ.targetKind !== "lesson" && occ.targetKind !== "targeted") ||
          !["ready", "in-progress"].includes(occ.state)) {
        return fail("STALE_PLAN", "That task has changed. Go back to Today and choose it again.", 409);
      }
      const base = serviceBaseUrl("learning");
      if (base) {
        const token = internalSenderSecret("INTERNAL_SERVICE_TOKEN");
        if (!token) return fail("UNAVAILABLE", "The lesson cannot start right now. Try again.", 503);
        const bridged = await fetch(`${base}/api/learning/lesson-shell/internal/today-occurrences`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-service-token": token, "x-internal-service": "web-bff" },
          body: JSON.stringify({
            id: occ.id, tenantId: occ.tenantId, learnerId: occ.learnerId, planId: occ.planId,
            civilDay: occ.civilDay, timeZone: occ.timeZone, slotKey: occ.slotKey, category: occ.category,
            targetKind: occ.targetKind, tutorSlug: occ.tutorSlug, objectiveId: occ.objectiveId,
            graphSkillId: occ.graphSkillId, contentVersion: occ.contentVersion, evidenceMode: occ.evidenceMode,
          }),
          signal: AbortSignal.timeout(3000),
        }).catch(() => null);
        // The endpoint is additive. Old services can still prepare without a binding.
        if (!bridged || (!bridged.ok && bridged.status !== 404)) {
          return fail("UNAVAILABLE", "The lesson cannot start right now. Go back to Today and try again.", 503);
        }
      }
      return ok({ receipt: {
        id: body.clientOpId, kind: "plan.item.start", actor: "learner", at: now.toISOString(), occurrenceId,
      } });
    }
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
